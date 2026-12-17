/* PetPals — the cabinet of sitters (walks, visits, boarding) and of vet clinics. Routes: /sitter/:view, /vet/:view.
   Common chrome, chat, requests, earnings and reviews come from ./core.jsx; this file adds bookings and guests. */
import { needsMe } from './Invites.jsx';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { itemsOn } from '../dashboard/ChecklistEditor.jsx';
import { Navigate, useLocation, useParams } from 'react-router-dom';
import { canTake, HOME_OF, proName, userKey, useSession } from '../../lib/users.js';
import { readAccount } from '../../lib/account.js';
import { useI18n, useMeta } from '../../i18n/I18nProvider.jsx';
import Icon from '../../components/Icon.jsx';
import { phoneHit, ls, ymd } from '../../lib/utils.js';
import Messages from '../dashboard/views/Messages.jsx';
import { PRO, initialServices } from './data.js';
import { hhmm, ownerOf } from './shared.jsx';
import { ProShell, offerSlots, offerTimes, stillRunning, useProCore, useSyncAccepted } from './core.jsx';
import { checklistOf, market, offerEur } from '../../lib/market.js';
import Today from './views/Today.jsx';
import Calendar from './views/Calendar.jsx';
import Requests from './views/Requests.jsx';
import Care from './views/Care.jsx';
import Earnings from './views/Earnings.jsx';
import Reviews from './views/Reviews.jsx';
import Services from './views/Services.jsx';
import HoursModal from '../groomer/HoursModal.jsx';
import { ClientModal, VisitModal } from './ClientModals.jsx';
import { visitOf, visits } from '../../lib/visits.js';
import { busyKey, hoursOf, slotLen } from '../groomer/availability.js';
import '../../styles/dashboard.css';
import '../../styles/provider.css';
import '../../styles/vet.css';
import Board from '../vet/Board.jsx';
import Schedule from '../vet/Schedule.jsx';
import VetClients, { clinicClients } from '../vet/Clients.jsx';
import Plans from '../vet/Plans.jsx';
import VetMoney from '../vet/Money.jsx';
import VetRequests, { clinicRequests } from '../vet/Requests.jsx';
import Clinic from '../vet/Clinic.jsx';
import { readVet, VET_PLANS, useVet } from '../../lib/vet.js';

/* An owner's published request (shared through localStorage, see Dashboard.jsx): notes, address … */
const ownerRequest = (reqId) => {
  if (reqId == null) return null;
  const v = ls.get('petpals:ownerRequests', {});
  return (Array.isArray(v) ? v : Object.values(v || {}).flat()).find((r) => r.id === reqId) || null;
};
const ownerNotes = (reqId) => ownerRequest(reqId)?.notes || '';
/* Where the booked job is — only now (the owner accepted my offer) the exact address, the flat and the point:
   the line for people, the point for the route button */
const bookingPlace = (r) => (r?.addr
  ? { address: [r.addr, r.unit].filter(Boolean).join(' · '), geo: r.geo || null }
  : { address: 'Tikkurilantie 44 B 12, Vantaa', geo: null });

/* Orders split into their walks / visits in the schedule (one item per day and time) */
const SPLIT = ['walking', 'sitting'];

const VIEWS = ['today', 'calendar', 'requests', 'messages', 'care', 'earnings', 'reviews', 'services', 'profile', 'board', 'plans', 'clinic', 'clients'];
const VET_ONLY = ['board', 'plans', 'clinic', 'clients'];
const VET_LABEL = [...VET_ONLY, 'calendar']; // clinics call the calendar «Расписание» (vet.nav.calendar)
/* Vet clinics: no price list — owners describe the problem, the clinic answers on its board (pages/vet) */
const VET_SIDE = [['board', 'kanban'], ['calendar', 'calendar-days'], ['clients', 'users'], ['requests', 'inbox'], ['messages', 'messages-square'], ['plans', 'file-signature'], ['earnings', 'wallet'], ['clinic', 'building-2']].filter(([v]) => VET_PLANS || v !== 'plans');
const VET_BOTTOM = VET_PLANS ? [['board', 'kanban', 'board'], ['calendar', 'calendar-days', 'calendar'], ['messages', 'messages-square', 'chat'], ['plans', 'file-signature', 'plans']]
  : [['board', 'kanban', 'board'], ['calendar', 'calendar-days', 'calendar'], ['requests', 'inbox', 'requests'], ['messages', 'messages-square', 'chat']];
const SIDE = [['today', 'sun'], ['calendar', 'calendar-days'], ['requests', 'inbox'], ['messages', 'messages-square'],
  ['care', 'bed-double'], ['earnings', 'wallet']];
// "My listing" and "Reviews" are opened now and then, not daily: from My profile (its card), the avatar menu and "More"
const EXTRA = [['services', 'id-card', 'acc.menu.listingD'], ['reviews', 'star', 'acc.menu.reviewsD']];
// phones: these four + "More" (everything else, ProShell)
const BOTTOM = [['today', 'sun', 'today'], ['calendar', 'calendar-days', 'calendar'], ['requests', 'inbox', 'requests'], ['messages', 'messages-square', 'chat']];
/* A request nearby is shown only if it fits my listing: the service is switched on and I take this kind of pet */
function fitsListing(uid, j) {
  const st = ls.get(userKey(uid, 'services'), null);
  if (!st) return true;
  if (st.services?.[j.svc] && !st.services[j.svc].on) return false;
  const kind = ['dog', 'cat'].includes(j.species) ? j.species : j.species ? 'other' : null;
  return !kind || !st.pets?.length || st.pets.includes(kind);
}

/* Cabinet settings for one account: everything comes from the account's real bookings, reviews and payments */
const coreFor = (user) => ({
  card: user.card || null, baseSplit: null,
  account: { avatar: readAccount(user.id).avatar || '', profile: { first: '', last: '', email: user.email, phone: '', city: '', addr: '', zip: '', langs: '' } },
  base: HOME_OF[user.role], views: VIEWS, storage: userKey(user.id, 'pro'), me: { id: user.id, role: user.role, name: proName(user), img: readAccount(user.id).avatar || '', rating: user.card?.rating ?? null },
  convs: () => [],
  // Sitters & walkers see care requests (grooming / training go to their own panels)
  // only requests this account may take (sitters: walks / sitting / boarding; vet clinics: vet visits…)
  jobFilter: (j) => canTake(user, j.svc) && fitsListing(user.id, j), reviews: () => [], // reviews come from the shared store (lib/reviews.js)
  transactions: () => [], defaultConv: null, convPrice: { amount: 15, kind: 'walk' },
});

/* Signed-in accounts of this role only (sitter | vet): others go to their own cabinet, guests to the login page */
export default function Provider({ role }) {
  const user = useSession();
  const location = useLocation();
  if (!user) return <Navigate to={'/login?next=' + encodeURIComponent(location.pathname)} replace />;
  if (user.role !== role) return <Navigate to={HOME_OF[user.role]} replace />;
  return <ProviderPanel key={user.id} user={user} />;
}

function ProviderPanel({ user }) {
  const { t } = useI18n();
  useMeta('meta.pro.title');
  const { view: rawView } = useParams();
  const view = VIEWS.includes(rawView) ? rawView : 'today';
  const cfg = useMemo(() => coreFor(user), [user.id]); // eslint-disable-line react-hooks/exhaustive-deps
  const core = useProCore(cfg);
  const { toast, postToOwner, addIncome } = core;

  const [bookings, setBookings] = useState([]);
  const [guests, setGuests] = useState([]);
  // What I offer (services, prices, pets) is saved: owners see it when they offer me a job (lib/pros.js)
  const [settings, setSettings] = useState(() => ls.get(userKey(user.id, 'services'), null) || initialServices());
  const [calDay, setCalDay] = useState(ymd(new Date()));
  /* Vet clinics: working hours per weekday (Calendar → "Working hours") — owners see
     the clinic's free appointment times in the home page search (groomer/availability.js). Sitters have none. */
  const isVet = user.role === 'vet';
  const vet = useVet();
  const vetCases = isVet ? vet.cases.filter((c) => c.clinicId === user.id) : [];
  // new requests: to this clinic, and open ones «to clinics nearby» that reach it and it hasn't answered
  const vetNew = isVet ? clinicRequests(vet, user.id).filter((c) => c.status === 'new').length : 0;
  const shownView = isVet ? (view === 'today' || (view === 'plans' && !VET_PLANS) ? 'board' : view) : VET_ONLY.includes(view) ? 'today' : view;
  const [hours, setHours] = useState(() => hoursOf(user.id, 'vet'));
  /* The clinic's visits (lib/vet.js cases with a time) for the Calendar: booked, at the clinic now, closed.
     Clicking one opens its card on the Board (vetSel is picked up there). */
  const vetVisits = isVet ? vetCases.filter((c) => ['booked', 'now', 'closed'].includes(c.status) && c.booking?.slot)
    .map((c) => ({ id: c.id, start: new Date(c.booking.slot), status: c.status, pet: c.pet, owner: c.owner, text: c.text, closedAt: c.final?.at || null })) : null;
  const [vetSel, setVetSel] = useState(null);
  const [vetClient, setVetClient] = useState(null); // «Клиенты»: the owner picked (also from the top search)
  useEffect(() => {
    if (!isVet) return;
    const len = slotLen('vet') * 60e3;
    const taken = [
      // a vet visit is one 30-min appointment (bookings from owners' requests are created with a 60-min default)
      ...bookings.filter((b) => ['upcoming', 'active'].includes(b.status)).map((b) => ({
        start: b.start, end: b.svc === 'vetVisit' ? new Date(b.start.getTime() + len) : b.end, offerId: b.offerId || null,
      })),
      // owners' visits booked on the clinic board (lib/vet.js)
      ...vetCases.filter((c) => ['booked', 'now'].includes(c.status) && c.booking?.slot).map((c) => { const start = new Date(c.booking.slot); return { start, end: new Date(start.getTime() + len), offerId: 'vet:' + c.id }; }),
      ...core.myOffers.filter((x) => x.status === 'pending').map((x) => { const { start } = offerTimes(x); return { start, end: new Date(start.getTime() + len), offerId: x.id }; }),
    ];
    ls.set(busyKey(user.id), taken.map((s) => ({ start: s.start.toISOString(), end: s.end.toISOString(), offerId: s.offerId })));
  }, [isVet, bookings, core.myOffers, user.id, vet]); // eslint-disable-line react-hooks/exhaustive-deps
  // started / finished walks and visits (lib/visits.js, shared with the owner) → the item's state after a reload
  const fromLog = (offerId, n) => {
    const v = visitOf(core.mk, offerId, n);
    if (v?.endedAt) return { status: 'done', startedAt: v.startedAt, endedAt: v.endedAt };
    if (v?.startedAt) return { status: 'active', startedAt: v.startedAt };
    return {};
  };
  // finished walks / visits of split orders: { offerId: [visitN, …] }
  const visitsDone = () => ls.get(userKey(user.id, 'visitsDone'), {}) || {};
  // An owner accepted my offer → it becomes a booking in my schedule (and disappears if they cancel)
  useSyncAccepted(core, setBookings, (x, list) => {
    const base = {
      offerId: x.id, svc: x.svc, pet: x.pet, species: x.species || 'dog', petImg: x.petImg,
      owner: 'm-' + x.id, where: x.where === 'owner' ? 'owner' : 'mine', ...bookingPlace(ownerRequest(x.reqId)), status: 'upcoming',
    };
    const id0 = Math.max(0, ...list.map((b) => b.id)) + 1;
    // walks / home visits: every walk / visit is its own item in the schedule (own start / finish, photo, checklist);
    // they stay one order (visitN of visitOf, the price shared) — the order is handed over with the last one
    if (SPLIT.includes(x.svc)) {
      const slots = offerSlots(x);
      if (slots.length > 1) {
        const each = Math.round((offerEur(x) / slots.length) * 100) / 100;
        const doneN = visitsDone()[x.id] || []; // walks / visits already finished (kept across reloads)
        return slots.map((s, i) => ({
          ...base, id: id0 + i, start: s.start, end: s.end, price: each, visitN: i + 1, visitOf: slots.length, orderTotal: offerEur(x), orderFrom: x.from, orderTo: x.to || x.from,
          ...(doneN.includes(i + 1) ? { status: 'done' } : {}),
          ...fromLog(x.id, i + 1),
        }));
      }
    }
    const { start, end } = offerTimes(x, 60);
    return { ...base, id: id0, start, end, price: offerEur(x), ...fromLog(x.id, 1) };
  });
  // Chat context ("About: …") expects request-like objects
  const requests = useMemo(() => bookings.map((b) => ({ id: b.id, svc: b.svc, pet: b.pet, from: ymd(b.start), to: ymd(b.end) })), [bookings]);

  /* Stays with the owner's daily checklist (accepted boarding / sitting offers). They show in "Care" from the
     moment the offer is accepted; ticks go to the shared marketplace, so the owner sees them live.
     Locally kept: stays already checked out + photo reports sent from them. */
  const today = ymd(new Date());
  const [stayLocal, setStayLocal] = useState(() => ls.get(userKey(user.id, 'stays'), { out: [], photos: {} }));
  const saveStayLocal = (fn) => setStayLocal((s) => { const n = fn(s); ls.set(userKey(user.id, 'stays'), n); return n; });
  const guestsView = useMemo(() => {
    const checksOf = (cl) => itemsOn(cl.items, today).map((it) => [it.id, !!cl.done?.[today]?.[it.id], it.time, it.text]);
    // checked-in guests that came from an owner's request use the owner's checklist instead of the default one
    const local = guests.map((g) => {
      const cl = g.reqId != null ? checklistOf(core.mk, g.reqId) : null;
      return cl ? { ...g, shared: true, cl, checks: checksOf(cl) } : g;
    });
    const stays = core.myOffers
      // only boarding guests stay with me; home visits are in the schedule (their checklist: the visit's details)
      .filter((x) => x.status === 'accepted' && x.reqId != null && x.svc === 'boarding' && x.to >= today && stillRunning(core.mk, x)
        && !stayLocal.out.includes(x.id) && !guests.some((g) => g.offerId === x.id))
      .map((x) => {
        const cl = checklistOf(core.mk, x.reqId);
        if (!cl) return null;
        const nights = Math.max(1, Math.round((new Date(x.to) - new Date(x.from)) / 864e5));
        return {
          id: 'o-' + x.id, offerId: x.id, reqId: x.reqId, shared: true, cl, upcoming: x.from > today, svc: x.svc,
          pet: x.pet, species: x.species || 'dog', breed: '', img: x.petImg, owner: 'm-' + x.id, from: x.from, to: x.to,
          pricePerNight: Math.round(offerEur(x) / nights), checks: checksOf(cl), notes: ownerNotes(x.reqId), photos: stayLocal.photos[x.id] || [],
        };
      })
      .filter(Boolean);
    // a stay from an offer: the pet has arrived only once I confirm it (stayLocal.in) — until then it's "arriving"
    return [...local.map((g) => ({ ...g, inAt: g.inAt || g.startedAt || 1 })), ...stays.map((g) => ({ ...g, inAt: stayLocal.in?.[g.offerId] || null }))];
  }, [guests, core.mk, core.myOffers, stayLocal, today]);

  const actions = {
    startJob(b) {
      const at = Date.now();
      setBookings((bs) => bs.map((x) => (x.id === b.id ? { ...x, status: 'active', startedAt: at } : x)));
      if (b.offerId) visits.start(b.offerId, b.visitN || 1, at); // the owner sees "started at …" live
      postToOwner(b.owner, b.id, t('pro.msg.started', { service: t(`chip.svc.${b.svc}`).toLowerCase(), pet: b.pet }));
      toast(t('pro.toast.started', { name: ownerOf(b.owner).name }));
    },
    finishJob(b, duration) {
      const at = Date.now();
      setBookings((bs) => bs.map((x) => (x.id === b.id ? { ...x, status: 'done', duration, endedAt: at } : x)));
      if (b.offerId) visits.finish(b.offerId, b.visitN || 1, at);
      // one walk / visit of a longer order: the order is handed over (escrow) only with its last one
      const left = b.visitOf ? bookings.filter((x) => x.offerId === b.offerId && x.id !== b.id && x.status !== 'done').length : 0;
      if (b.visitOf) { const all = visitsDone(); ls.set(userKey(user.id, 'visitsDone'), { ...all, [b.offerId]: [...new Set([...(all[b.offerId] || []), b.visitN])] }); }
      // from an owner's request → the escrow (owner confirms, then it's paid); demo bookings → straight to income
      if (b.offerId) { if (!left) core.completeOffer(b.offerId); } else addIncome(b.svc, b.owner, b.price);
      postToOwner(b.owner, b.id, b.visitOf
        ? t('cab.visit.finishedN', { n: b.visitN, total: b.visitOf, pet: b.pet, time: duration })
        : t('pro.msg.finished', { pet: b.pet, time: duration }));
      toast(b.visitOf && left ? t('cab.visit.toastLeft', { n: left }) : t('pro.toast.finished', { time: duration }));
    },
    /* a schedule item without an owner's request (local demo booking): it becomes a guest right away */
    checkInBooking(b) {
      setBookings((bs) => bs.map((x) => (x.id === b.id ? { ...x, status: 'done' } : x)));
      // a booking from an owner's request keeps the link to it → the guest card shows the owner's checklist
      const reqId = b.offerId ? core.myOffers.find((x) => x.id === b.offerId)?.reqId ?? null : null;
      setGuests((gs) => [...gs, {
        id: 'b' + b.id, offerId: b.offerId, reqId, pet: b.pet, species: b.species, breed: '', img: b.petImg, owner: b.owner, from: ymd(new Date()), to: ymd(b.end),
        pricePerNight: Math.round(b.price / Math.max(1, Math.round((b.end - b.start) / 864e5))),
        checks: [['food', false], ['eveningWalk', false]],
        notes: (reqId != null && ownerNotes(reqId)) || core.convs.find((c) => c.id === b.owner)?.msgs.at(-1)?.[1] || '', photos: [],
      }]);
      toast(t('pro.toast.checkedIn', { pet: b.pet }));
    },
    sendPhoto(b, url) {
      postToOwner(b.owner, b.id, t('pro.msg.visitPhoto', { pet: b.pet }), url);
      toast(t('pro.toast.photo', { name: ownerOf(b.owner).name }));
    },
    /* the owner's list, any day of the stay up to today (catching up on yesterday is fine; tomorrow is not yet) */
    toggleCheckOn(g, itemId, day) {
      if (g?.shared && day <= today && day >= g.from) market.toggleCheck(g.reqId, itemId, day);
    },
    toggleCheck(gid, i) {
      const g = guestsView.find((x) => x.id === gid);
      if (g?.shared) {
        // the owner's checklist: ticked per day in the shared marketplace (not before the stay starts)
        if (!g.upcoming) market.toggleCheck(g.reqId, g.checks[i][0], today);
        return;
      }
      setGuests((gs) => gs.map((x) => (x.id === gid ? { ...x, checks: x.checks.map((c, k) => (k === i ? [c[0], !c[1], c[2]] : c)) } : x)));
    },
    /* "The pet has arrived": the stay starts, the checklist opens, the owner gets a message */
    checkIn(g, outDate) {
      saveStayLocal((s) => ({ ...s, in: { ...(s.in || {}), [g.offerId]: Date.now() } }));
      if (g.offerId) market.checkIn(g.offerId); // the owner sees it: the stay has begun, cancelling is closed
      postToOwner(g.owner, null, t('pro.stay.inMsg', { pet: g.pet, date: outDate }));
      toast(t('pro.stay.inToast', { pet: g.pet }));
    },
    photoReport(g, url) {
      if (guests.some((x) => x.id === g.id)) setGuests((gs) => gs.map((x) => (x.id === g.id ? { ...x, photos: [...x.photos, url] } : x)));
      else saveStayLocal((s) => ({ ...s, photos: { ...s.photos, [g.offerId]: [...(s.photos[g.offerId] || []), url] } }));
      postToOwner(g.owner, null, t('pro.care.reportMsg', { pet: g.pet }), url);
      toast(t('pro.toast.report', { name: ownerOf(g.owner).name }));
    },
    checkout(g) {
      const nights = Math.max(1, Math.round((new Date(g.to) - new Date(g.from)) / 864e5));
      if (guests.some((x) => x.id === g.id)) {
        setGuests((gs) => gs.filter((x) => x.id !== g.id));
        // a guest from an owner's request is paid through the escrow; demo guests straight to income.
        // Its offer stays "accepted", so mark the stay as checked out — otherwise it comes back as a stay from the offer
        if (g.offerId) {
          core.completeOffer(g.offerId);
          saveStayLocal((s) => ({ ...s, out: [...s.out, g.offerId] }));
        } else addIncome('boarding', g.owner, nights * g.pricePerNight);
      } else {
        // a stay shown straight from the accepted offer: close its booking; the escrow pays once (markDone is idempotent)
        const b = bookings.find((x) => x.offerId === g.offerId);
        core.completeOffer(g.offerId);
        if (b) setBookings((bs) => bs.map((x) => (x.id === b.id ? { ...x, status: 'done' } : x)));
        saveStayLocal((s) => ({ ...s, out: [...s.out, g.offerId] }));
      }
      toast(t('pro.toast.checkout', { pet: g.pet }));
    },
    ...(isVet ? {
      saveHours(h) { setHours(h); ls.set(userKey(user.id, 'hours'), h); toast(t('gr.hours.saved')); },
      openHours: () => core.setModal('hours'),
      vetVisits, vetSel, setVetSel, uid: user.id, vetClient, setVetClient,
      // everything owners see lives in «Профиль клиники»; «Мой профиль» is only the account (no address / name twice)
      accountOnly: true, profileLabel: 'acc.account',
      openVetCase: (id) => { setVetSel(id); core.go('board'); },
    } : {}),
    saveSettings(s) { setSettings(s); ls.set(userKey(user.id, 'services'), s); toast(t('anq.saved')); },
    /* how far requests are shown (Requests → "Nearby", Today, the home page job board); 0 = any distance */
    setRadius(r) { setSettings((st) => { const n = { ...st, radius: r }; ls.set(userKey(user.id, 'services'), n); return n; }); },
  };

  const ctx = {
    ...core, ...actions, view, pro: { ...PRO, ...core.identity, rating: core.rated.rating, reviews: core.rated.count }, priceCur: settings.priceCur || 'EUR', bookings, guests: guestsView, settings, calDay, setCalDay, requests, hours: isVet ? hours : null,
    radius: settings.radius ?? 5,
    langsInListing: true, // languages are chosen in "My listing", not in My profile (account/AccountView.jsx)
    reviewsInProfile: true, // "Reviews" is reached from My profile's card (account/AccountView.jsx), not the sidebar
    weekly: Array(8).fill(0), earnBase: { month: 0, total: 0 }, ratingSplit: core.rated.split,
    msgConfig: { emptyKey: 'pro.msg.emptyD',
      replyPrefix: 'pro.reply.',
      // the chat's dossier: what the owner asked to do every day + my calendar
      dossier: ({ offer }, d) => {
        const items = offer?.reqId != null ? checklistOf(d.mk, offer.reqId)?.items || [] : [];
        return {
          blocks: [items.length > 0 && { title: t('dash.dos.care'), text: items.map((x) => (x.time ? x.time + ' ' : '') + x.text).join(' · ') }],
          actions: [{ icon: 'calendar-days', label: t('pro.msg.calendar'), onClick: () => core.go('calendar') }],
        };
      },
      // the person I write with: their profile (pets with feeding / health, my bookings with them) + my calendar
      onPerson: (c) => core.setModal({ client: c.id }),
      actions: (c) => (
        <span className="dash-chat__acts">
          <button type="button" className="btn btn--soft btn--xs" onClick={() => core.go('calendar')} aria-label={t('pro.msg.calendar')} title={t('pro.msg.calendar')}>
            <Icon name="calendar-days" size="xs" />
          </button>
        </span>
      ),
    },
    openVisit: (id) => core.setModal({ visit: id }),
  };

  /* Search across schedule, guests, requests and chats */
  const buildSearch = useCallback((q, f, d) => {
    const norm = (s) => String(s ?? '').toLowerCase();
    const out = [];
    if (d.uid && d.setVetClient) {
      const vc = clinicClients(readVet(), d.uid).filter((o) => [o.name, ...o.pets.map((p) => p.name)].map(norm).join(' ').includes(q) || phoneHit(o.phone, q))
        .map((o) => ({ key: 'vc' + o.id, icon: 'user-round', tile: 'tile--secondary', title: o.name, sub: [o.pets.map((p) => p.name).join(', '), phoneHit(o.phone, q) && o.phone].filter(Boolean).join(' · '),
          run: () => { d.setVetClient(o.id); d.go('clients'); } }));
      if (vc.length) out.push([t('vet.nav.clients'), vc]);
    }
    const bk = d.bookings.filter((b) => [b.pet, ownerOf(b.owner).name, f.svcName(b.svc), b.address].map(norm).join(' ').includes(q))
      .map((b) => ({ key: 'b' + b.id, icon: 'calendar-days', tile: 'tile--accent', title: `${f.svcName(b.svc)} · ${b.pet}`,
        sub: `${f.shortDate(ymd(b.start))} ${hhmm(b.start)} · ${ownerOf(b.owner).name}`, run: () => { d.setCalDay(ymd(b.start)); d.go('calendar'); } }));
    if (bk.length) out.push([t('pro.nav.calendar'), bk]);
    const gs = d.guests.filter((g) => [g.pet, g.breed, ownerOf(g.owner).name, g.notes].map(norm).join(' ').includes(q))
      .map((g) => ({ key: 'g' + g.id, icon: 'bed-double', tile: 'tile--secondary', title: g.pet, sub: ownerOf(g.owner).name, run: () => d.go('care') }));
    if (gs.length) out.push([t('pro.nav.care'), gs]);
    const js = d.allJobs.filter((j) => [j.pet, j.owner, j.notes, f.svcName(j.svc)].map(norm).join(' ').includes(q))
      .map((j) => ({ key: 'j' + j.id, icon: 'inbox', tile: 'tile--muted', title: `${f.svcName(j.svc)} · ${j.pet}`, sub: j.owner,
        run: () => { d.setReqTab(d.jobState(j)); d.go('requests'); } }));
    if (js.length) out.push([t('pro.nav.requests'), js]);
    const cs = d.convs.filter((c) => norm(c.name).includes(q) || c.msgs.some((m) => norm(m[1]).includes(q)))
      .map((c) => ({ key: 'c' + c.id, icon: 'message-circle', tile: 'tile--accent', title: c.name, sub: c.msgs.at(-1)?.[1] || '',
        run: () => { d.go('messages'); d.openConv(c.id); } }));
    if (cs.length) out.push([t('pro.nav.messages'), cs]);
    return out;
  }, [t]);

  return (
    <ProShell
      ctx={ctx} view={shownView} tag={isVet ? t('vet.badge') : t('pro.badge')}
      side={isVet ? VET_SIDE.map(([v, ic]) => [v, ic, t(VET_LABEL.includes(v) ? 'vet.nav.' + v : 'pro.nav.' + v)]) : SIDE.map(([v, ic]) => [v, ic, t('pro.nav.' + v)])}
      menuExtra={isVet ? [['clinic', 'building-2', t('vet.nav.clinic'), t('acc.menu.clinicD')]] : []}
      extra={(isVet ? EXTRA.filter(([v]) => v === 'reviews') : EXTRA).map(([v, ic, hint]) => [v, ic, t('pro.nav.' + v), t(hint)])}
      bottom={isVet ? VET_BOTTOM.map(([v, ic, k]) => [v, ic, t(VET_LABEL.includes(v) ? 'vet.nav.' + v : 'pro.navm.' + k)]) : BOTTOM.map(([v, ic, k]) => [v, ic, t('pro.navm.' + k)])}
      counts={{ board: vetNew, today: core.invites.filter(needsMe).length, requests: isVet ? vetNew : core.invites.filter(needsMe).length + core.cancels.length, messages: core.unread, care: guestsView.length }} mutedCounts={['care']}
      notifs={[]}
      user={{ img: core.account.avatar, name: proName(user), sub: core.rated.rating != null ? `★ ${core.rated.rating} · ${t('pro.reviewsCount', { n: core.rated.count })}` : t('pro.newAccount'), onClick: () => core.go('services') }}
      search={{ build: buildSearch, placeholderKey: 'pro.search' }}
      extraModals={<>
        {isVet && <HoursModal open={core.modal === 'hours'} leadKey="pro.vetHours.lead" labelOf={(b) => b.pet}
          items={bookings.filter((b) => b.status === 'upcoming').map((b) => ({ ...b, status: 'booked' }))} />}
        {/* the client (owner) and one booking with everything the job needs */}
        <ClientModal target={core.modal?.client ?? null} onClose={core.closeModal} />
        <VisitModal id={core.modal?.visit ?? null} onClose={core.closeModal} />
      </>}
    >
      {shownView === 'board' && <Board />}
      {shownView === 'plans' && <Plans />}
      {shownView === 'clinic' && <Clinic />}
      {shownView === 'clients' && <VetClients />}
      {view === 'today' && shownView === 'today' && <Today />}
      {view === 'calendar' && (isVet ? <Schedule /> : <Calendar />)}
      {view === 'requests' && (isVet ? <VetRequests /> : <Requests />)}
      {view === 'messages' && <Messages />}
      {view === 'care' && <Care />}
      {view === 'earnings' && (isVet ? <VetMoney /> : <Earnings />)}
      {view === 'reviews' && <Reviews />}
      {view === 'services' && <Services />}
    </ProShell>
  );
}
