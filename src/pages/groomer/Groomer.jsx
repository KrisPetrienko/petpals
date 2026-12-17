/* PetPals — groomer / grooming-salon dashboard. Routes: /groomer/:view.
   Shared chrome, chat, requests, earnings and reviews come from ../provider/core.jsx;
   this file adds appointments (status flow), clients with visit history and the price list. */
import { needsMe } from '../provider/Invites.jsx';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { Navigate, useLocation, useParams } from 'react-router-dom';
import { HOME_OF, proName, userKey, useSession } from '../../lib/users.js';
import { readAccount } from '../../lib/account.js';
import { useI18n, useMeta } from '../../i18n/I18nProvider.jsx';
import Icon from '../../components/Icon.jsx';
import { initialsAvatar, phoneHit, ls, money, money2, toEur, ymd } from '../../lib/utils.js';
import { marketOf } from '../../lib/markets.js';
import Messages from '../dashboard/views/Messages.jsx';
import { ClientModal } from '../provider/ClientModals.jsx';
import Requests from '../provider/views/Requests.jsx';
import Earnings from '../provider/views/Earnings.jsx';
import Reviews from '../provider/views/Reviews.jsx';
import { ProShell, clientKeyOf, offerTimes, useProCore, useSyncAccepted } from '../provider/core.jsx';
import { offerEur } from '../../lib/market.js';
import { invites } from '../../lib/invites.js';
import { capFirst, hhmm, ownerOf } from '../provider/shared.jsx';
import { GR, initialPrices } from './data.js';
import ApptModal from './ApptModal.jsx';
import { ProposeModal } from '../provider/modals.jsx';
import HoursModal from './HoursModal.jsx';
import { ACTIVE_ST, overlaps } from './shared.jsx';
import { DEFAULT_HOURS, scheduleProblem } from './hours.js';
import { busyKey } from './availability.js';
import { pickOf, slotPatch, slotTime, toSlotJson } from '../../lib/slots.js';
import { market } from '../../lib/market.js';
import { payments } from '../../lib/payments.js';
import Today from './views/Today.jsx';
import Calendar from './views/Calendar.jsx';
import Clients from './views/Clients.jsx';
import Prices from './views/Prices.jsx';
import Listing from './views/Listing.jsx';
import { fillRemind, salonOf, saveSalon as storeSalon } from '../../lib/salonProfile.js';
import '../../styles/dashboard.css';
import '../../styles/provider.css';

const VIEWS = ['today', 'calendar', 'requests', 'messages', 'clients', 'prices', 'earnings', 'reviews', 'listing', 'profile'];
const SIDE = [['today', 'sun'], ['calendar', 'calendar-days'], ['requests', 'inbox'], ['messages', 'messages-square'],
  ['clients', 'paw-print'], ['prices', 'scissors'], ['earnings', 'wallet']];
/* Like a sitter's cabinet: the salon listing and the reviews belong to the account (menu, My profile card), not the sidebar */
const EXTRA = [['listing', 'id-card', 'sal.title', 'sal.menuD'], ['reviews', 'star', 'gr.nav.reviews', 'acc.menu.reviewsD']];
const BOTTOM = [['today', 'sun', 'today'], ['calendar', 'calendar-days', 'calendar'], ['clients', 'paw-print', 'clients'], ['messages', 'messages-square', 'chat'], ['earnings', 'wallet', 'earnings']];
const GROOMING = (j) => j.svc === 'grooming';
/* Cabinet settings for one account: everything comes from the account's real bookings, reviews and payments */
const coreFor = (user) => ({
  card: user.card || null, baseSplit: null,
  account: { avatar: readAccount(user.id).avatar || '', profile: { first: '', last: '', business: '', email: user.email, phone: '', city: '', addr: '', zip: '', langs: '' } },
  base: '/groomer', views: VIEWS, storage: userKey(user.id, 'gr'), me: { id: user.id, role: 'groomer', name: proName(user), img: readAccount(user.id).avatar || '', rating: user.card?.rating ?? null }, convs: () => [], reviews: () => [], // reviews come from the shared store (lib/reviews.js)
  transactions: () => [], defaultConv: null, convPrice: { amount: 45, kind: 'from' }, jobFilter: GROOMING,
});
const mmss = (ms) => { const s = Math.max(0, Math.floor(ms / 1000)); return `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`; };
/* The client card has no "coat" / "behaviour" fields any more: what was written there moves into "My notes" */
const foldNotes = (c) => {
  const old = [c.coat, c.behavior].map((x) => String(x || '').trim()).filter(Boolean);
  const { coat, behavior, ...rest } = c; // eslint-disable-line no-unused-vars
  if (!old.length) return rest;
  const memo = String(c.memo || '').trim();
  return { ...rest, memo: [memo, ...old.filter((x) => !memo.includes(x))].filter(Boolean).join('\n') };
};
const foldAll = (cs) => Object.fromEntries(Object.entries(cs || {}).map(([k, c]) => [k, foldNotes(c)]));
const reviveAppt = (a) => ({ ...a, start: new Date(a.start), end: new Date(a.end) });
const slug = (s) => s.toLowerCase().replace(/[^a-z0-9а-яёіїєґ]+/gi, '-').replace(/^-|-$/g, '') || 'pet';

/* Signed-in groomer accounts only: others go to their own cabinet, guests to the login page */
export default function Groomer() {
  const user = useSession();
  const location = useLocation();
  if (!user) return <Navigate to={'/login?next=' + encodeURIComponent(location.pathname)} replace />;
  if (user.role !== 'groomer') return <Navigate to={HOME_OF[user.role]} replace />;
  return <GroomerPanel key={user.id} user={user} />;
}

function GroomerPanel({ user }) {
  const { t, locale } = useI18n();
  useMeta('meta.gr.title');
  const { view: rawView } = useParams();
  const view = VIEWS.includes(rawView) ? rawView : 'today';
  const cfg = useMemo(() => coreFor(user), [user.id]); // eslint-disable-line react-hooks/exhaustive-deps
  const core = useProCore(cfg);
  const { toast, postToOwner, addIncome } = core;

  // Price list exactly as the groomer typed it, in their own currency; `prices` = the same in EUR at today's rate
  // The price list is saved: owners see what the salon offers and from what price (lib/pros.js)
  const [priceList, setPrices] = useState(() => ls.get(userKey(user.id, 'prices'), null) || initialPrices());
  const priceCur = marketOf().currency; // currency of the demo price list: the default market's (each saved cell has its own in curs)
  const prices = useMemo(() => Object.fromEntries(Object.entries(priceList).map(([k, v]) => [k, {
    ...v, price: Object.fromEntries(Object.entries(v.price).map(([s, a]) => [s, toEur(Number(a) || 0, v.curs?.[s] || priceCur)])),
  }])), [priceList, priceCur, t]); // eslint-disable-line react-hooks/exhaustive-deps
  // Appointments and clients are kept in this browser (they used to vanish on every reload).
  const [boot] = useState(() => {
    const saved = ls.get(userKey(user.id, 'appts'), null);
    if (saved) return { appts: saved.map(reviveAppt), clients: foldAll(ls.get(userKey(user.id, 'clients'), {})) };
    return { appts: [], clients: foldAll(ls.get(userKey(user.id, 'clients'), {})) };
  });
  const [ownClients, setClients] = useState(boot.clients);
  const [appts, setAppts] = useState(boot.appts);
  useEffect(() => { ls.set(userKey(user.id, 'appts'), appts); }, [appts, user.id]);
  useEffect(() => { ls.set(userKey(user.id, 'clients'), ownClients); }, [ownClients, user.id]);
  // Owners who accepted my offer become clients (their pet card), editable like any other client
  // The owner's request carries the pet size and flags (mats, nervous, first groom → my notes; sensitive skin → allergies)
  const flagNote = (x, keys) => keys.filter((k) => x.flags?.includes(k)).map((k) => t('dash.req.groom.flag.' + k)).join(' · ');
  const marketClients = useMemo(() => Object.fromEntries(core.myOffers.filter((x) => x.status === 'accepted').sort((a, b) => a.ts - b.ts).map((x) => [clientKeyOf(x), {
    pet: x.pet, species: x.species || 'dog', breed: '', size: x.size || 'M', img: x.petImg, owner: 'm-' + x.id, phone: '',
    memo: flagNote(x, ['mats', 'anxious', 'firstTime']), allergies: flagNote(x, ['sensitive']), history: [],
  }])), [core.myOffers, t]); // eslint-disable-line react-hooks/exhaustive-deps
  const clients = useMemo(() => ({ ...marketClients, ...ownClients }), [marketClients, ownClients]);
  // the cards in use: not archived, not deleted (all of them stay in `clients` so past appointments still show the pet)
  const activeClients = useMemo(() => Object.fromEntries(Object.entries(clients).filter(([, c]) => !c.archivedAt && !c.deletedAt)), [clients]);
  const baseClient = (cs, id) => cs[id] || marketClients[id];
  // Accepted offer → appointment with the services the owner asked for (duration from my price list)
  const servicesOf = (x) => { const s = (x.services || []).filter((k) => prices[k]); return s.length ? s : ['fullGroom']; };
  const minutesOf = (x) => Math.max(15, servicesOf(x).reduce((m, k) => m + (prices[k]?.min || 0), 0));
  useSyncAccepted(core, setAppts, (x, list) => {
    const { start } = offerTimes(x);
    return { id: Math.max(0, ...list.map((a) => a.id)) + 1, offerId: x.id, client: clientKeyOf(x), services: servicesOf(x),
      start, end: new Date(start.getTime() + minutesOf(x) * 60e3), price: offerEur(x), note: '', status: 'booked', photos: {} };
  }, (p) => (p?.status === 'captured' ? 'paid' : 'done')); // paid by the owner = closed; finished, not confirmed yet = done
  // A PetPals booking the owner paid goes into the pet's history too (once per booking), like a visit paid at the desk
  useEffect(() => {
    const add = appts.filter((a) => a.offerId && a.status === 'paid' && !(baseClient(ownClients, a.client)?.history || []).some((h) => h.offerId === a.offerId));
    if (!add.length) return;
    setClients((cs) => {
      const next = { ...cs };
      add.forEach((a) => { const c = next[a.client] || marketClients[a.client]; if (!c) return; next[a.client] = { ...c, history: [{ offerId: a.offerId, date: ymd(a.start), services: a.services, price: a.price, before: a.photos?.before, after: a.photos?.after }, ...(c.history || [])] }; });
      return next;
    });
  }, [appts]); // eslint-disable-line react-hooks/exhaustive-deps
  /* One groomer = one pet at a time. A time is taken by an active appointment or by an offer I sent and the
     owner hasn't answered yet (if they accept, it becomes an appointment at that time). */
  const taken = useMemo(() => [
    ...appts.filter((a) => ACTIVE_ST.includes(a.status)).map((a) => ({ apptId: a.id, offerId: a.offerId || null, start: a.start, end: a.end, pet: clients[a.client]?.pet || '' })),
    ...core.myOffers.filter((x) => x.status === 'pending').flatMap((x) => {
      // times I proposed are not held — only the one the owner picked, until I confirm it
      if (x.slots?.length || x.askPick) { const pk = pickOf(x); return pk ? [{ jobId: x.jobId, offerId: x.id, offer: true, held: true, start: pk.start, end: pk.end, pet: x.pet }] : []; }
      const { start } = offerTimes(x);
      return [{ jobId: x.jobId, offerId: x.id, offer: true, start, end: new Date(start.getTime() + minutesOf(x) * 60e3), pet: x.pet }];
    }),
  ], [appts, clients, core.myOffers, prices]);
  // Owners see the salon's free time in the home page search (availability.js): save what is taken
  useEffect(() => {
    ls.set(busyKey(user.id), taken.map((s) => ({ start: s.start.toISOString(), end: s.end.toISOString(), offerId: s.offerId })));
  }, [taken, user.id]);
  /** What already occupies [start, end) — skipping the appointment being edited / the job being re-offered */
  const clashOf = useCallback((start, end, { apptId, jobId } = {}) => taken.find((s) =>
    (apptId == null || s.apptId !== apptId) && (jobId == null || s.jobId !== jobId) && overlaps(s, { start, end })) || null, [taken]);

  /* Working hours per weekday (Settings → "Working hours"), kept in this browser */
  const [hours, setHours] = useState(() => ({ ...DEFAULT_HOURS, ...ls.get(userKey(user.id, 'hours'), {}) }));
  /**
   * Can [start, end) be booked? null, or { type, msg } — closed date, weekly day off, outside hours, or taken.
   * context 'offer' words the message for responding to an owner's request.
   */
  const checkSlot = useCallback((start, end, { apptId, jobId, context } = {}) => {
    const wd = capFirst(new Intl.DateTimeFormat(locale, { weekday: 'long' }).format(start));
    const h = hours[start.getDay()];
    const offer = context === 'offer';
    // nothing can be booked, offered or accepted for a time already gone (editing a visit without moving it is fine)
    const orig = apptId != null ? appts.find((a) => a.id === apptId) : null;
    if (start < new Date() && !(orig && orig.start.getTime() === start.getTime())) return { type: 'past', msg: t('pro.slot.past') };
    // a direct request from an owner (Requests → Direct offers): the same checks, worded for accepting it
    if (context === 'invite') {
      const sc = scheduleProblem(hours, core.blocked, start, end);
      if (sc) return { type: sc, msg: t('pro.inv.x.' + sc, { day: wd, from: h?.from, to: h?.to }) };
      const cl = clashOf(start, end, { apptId, jobId });
      return cl ? { type: 'busy', msg: t(cl.offer ? 'pro.inv.x.busyOffer' : 'pro.inv.x.busy', { pet: cl.pet, time: hhmm(cl.start), end: hhmm(cl.end) }) } : null;
    }
    const sched = scheduleProblem(hours, core.blocked, start, end);
    if (sched === 'closed') return { type: sched, msg: t(offer ? 'jobs.closedDay' : 'gr.appt.dayOff') };
    if (sched === 'dayOff') return { type: sched, msg: t(offer ? 'jobs.weekOff' : 'gr.hours.dayOffMsg', { day: wd }) };
    if (sched === 'hours') return { type: sched, msg: t(offer ? 'jobs.outsideHours' : 'gr.hours.outside', { day: wd, from: h.from, to: h.to }) };
    const c = clashOf(start, end, { apptId, jobId });
    if (c) {
      const key = offer ? (c.offer ? 'jobs.busyOffer' : 'jobs.busy') : (c.offer ? 'gr.appt.overlapOffer' : 'gr.appt.overlap');
      return { type: 'busy', msg: t(key, { pet: c.pet, time: hhmm(c.start) }) };
    }
    return null;
  }, [hours, core.blocked, clashOf, locale, t, appts]);

  /* Can I accept this direct request? The time it needs (its services from my price list) must be free and in my hours —
     accepting two requests for the same time put two pets in one slot (the earlier one hidden under the later one) */
  const inviteProblem = useCallback((x) => {
    if (!x || x.status !== 'invited') return null;
    const { start } = offerTimes(x);
    return checkSlot(start, new Date(start.getTime() + minutesOf(x) * 60e3), { context: 'invite' });
  }, [checkSlot, prices]); // eslint-disable-line react-hooks/exhaustive-deps

  /* The salon listing (lib/salonProfile.js): who / where / about / photos / works, and client reminders */
  const [salon, setSalon] = useState(() => salonOf(user.id));

  const [selClient, setSelClient] = useState(null);
  const [selAppt, setSelAppt] = useState(null);
  const [weekOffset, setWeekOffset] = useState(0);
  const [, setTick] = useState(0);

  // Re-render every second while a grooming is in progress (timer)
  const running = appts.some((a) => a.status === 'inProgress');
  useEffect(() => {
    if (!running) return undefined;
    const id = setInterval(() => setTick((n) => n + 1), 1000);
    return () => clearInterval(id);
  }, [running]);

  // Chat context ("About: …") expects request-like objects
  const requests = useMemo(() => appts.map((a) => ({ id: a.id, svc: 'grooming', pet: clients[a.client]?.pet || '', from: ymd(a.start), to: ymd(a.end) })), [appts, clients]);
  // Service name: the salon's own name from the price list, else the standard (translated) one
  const grSvc = (k) => prices[k]?.name?.trim() || (t('gr.svc.' + k) !== 'gr.svc.' + k ? t('gr.svc.' + k) : t('gr.pr.newName'));
  const patch = (id, p) => setAppts((as) => as.map((x) => (x.id === id ? { ...x, ...p } : x)));
  const petOf = (a) => clients[a.client];

  const actions = {
    elapsed: (startedAt) => mmss(Date.now() - startedAt),
    setStatus(a, status) {
      const c = petOf(a);
      const owner = ownerOf(c.owner).name;
      if (status === 'arrived') { patch(a.id, { status }); toast(t('gr.toast.arrived', { pet: c.pet })); }
      if (status === 'noShow') { patch(a.id, { status }); toast(t('gr.toast.noShow', { pet: c.pet })); }
      if (status === 'inProgress') {
        patch(a.id, { status, startedAt: Date.now() });
        postToOwner(c.owner, a.id, t('gr.msg.started', { pet: c.pet }));
        toast(t('gr.toast.started', { name: owner }));
      }
      if (status === 'done') {
        const time = mmss(Date.now() - (a.startedAt || Date.now()));
        patch(a.id, { status, duration: time });
        postToOwner(c.owner, a.id, t('gr.msg.finished', { pet: c.pet, amount: money(locale, a.price) }), a.photos.after);
        // booked through PetPals: the owner confirms in their cabinet and the escrow pays me
        if (a.offerId) core.completeOffer(a.offerId); else toast(t('gr.toast.finished', { pet: c.pet, name: owner, time }));
      }
      if (status === 'paid') {
        patch(a.id, { status });
        // salon clients pay at the desk; PetPals bookings were already paid through the escrow
        if (!a.offerId) addIncome('grooming', c.owner, a.price);
        // The visit goes into the pet's history (with before/after photos if any)
        setClients((cs) => ({ ...cs, [a.client]: { ...baseClient(cs, a.client), history: [
          { offerId: a.offerId || null, date: ymd(a.start), services: a.services, price: a.price, before: a.photos.before, after: a.photos.after }, ...baseClient(cs, a.client).history] } }));
        toast(a.offerId ? t('gr.toast.closedOnline', { pet: c.pet }) : t('gr.toast.paid', { amount: money2(locale, a.price) }));
      }
    },
    setPhoto(a, kind, url) {
      patch(a.id, { photos: { ...a.photos, [kind]: url } });
      // the pet still has only its initial (typed in by hand, no photo): the first «after» photo becomes its picture and stays
      if (kind === 'after' && url) setClients((cs) => (cs[a.client] && String(cs[a.client].img || '').startsWith('data:image/svg') ? { ...cs, [a.client]: { ...cs[a.client], img: url } } : cs));
      toast(t(kind === 'before' ? 'gr.toast.before' : 'gr.toast.after'));
    },
    sendPhotos(a) {
      const c = petOf(a);
      if (a.photos.before) postToOwner(c.owner, a.id, t('gr.msg.photos', { pet: c.pet }), a.photos.before);
      if (a.photos.after) postToOwner(c.owner, a.id, a.photos.before ? '' : t('gr.msg.photos', { pet: c.pet }), a.photos.after);
      toast(core.isOffline(c.owner) ? t('gr.toast.kept') : t('gr.toast.sent', { name: ownerOf(c.owner).name }));
    },
    /* Returns false (and saves nothing) if the time is already taken */
    /* a client typed by hand (from «New appointment» or «New client» on Clients); returns the new card's id */
    addClient(newClient) {
      let cid = slug(newClient.pet);
      while (clients[cid]) cid += '-2';
      // the address typed with the client; for a known owner, the one already on their other pets
      const typed = newClient.address && String(newClient.address.addr || '').trim() ? { ...newClient.address, addr: newClient.address.addr.trim() } : null;
      const address = typed || Object.values(clients).find((c) => c.owner === newClient.owner && c.address?.addr)?.address || null;
      setClients((cs) => ({ ...cs, [cid]: {
        ...(address ? { address } : {}),
        pet: newClient.pet, species: newClient.species, ...(newClient.species === 'other' && newClient.kind?.trim() ? { kind: newClient.kind.trim() } : {}), breed: newClient.breed, size: newClient.size,
        img: newClient.img || initialsAvatar(newClient.pet, ''), // typed by hand: the pet's initial, not a stock dog
        owner: newClient.owner, phone: newClient.phone, allergies: '', memo: '', history: [],
      } }));
      return cid;
    },
    saveAppt({ id, clientId, newClient, services, start, end, price, note }) {
      const problem = checkSlot(start, end, { apptId: id });
      if (problem) { toast(problem.msg); return false; }
      const cid = newClient ? actions.addClient(newClient) : clientId;
      if (id != null) {
        patch(id, { services, start, end, price, note });
        toast(t('gr.toast.updated'));
      } else {
        const nid = Math.max(0, ...appts.map((a) => a.id)) + 1;
        setAppts((as) => [...as, { id: nid, client: cid, services, start, end, price, note, status: 'booked', photos: {} }]);
        setSelAppt(nid);
        toast(t('gr.toast.created', { pet: newClient ? newClient.pet : clients[cid].pet, date: new Intl.DateTimeFormat(locale, { day: 'numeric', month: 'short' }).format(start), time: hhmm(start) }));
      }
      return true;
    },
    cancelAppt(a) {
      // booked through PetPals: the owner must know why and get the money back (the appointment leaves with the offer)
      if (a.offerId) { core.setModal({ proCancel: a.offerId }); return; }
      setAppts((as) => as.filter((x) => x.id !== a.id));
      if (selAppt === a.id) setSelAppt(null);
      toast(t('gr.toast.cancelled'));
    },

    /* Archive (a "trash"): the card leaves the lists, search and booking dialogs; it can be restored any time */
    archiveClient(id) {
      setClients((cs) => ({ ...cs, [id]: { ...baseClient(cs, id), archivedAt: ymd(new Date()) } }));
      if (selClient === id) setSelClient(null);
      toast(t('arc.toast', { pet: clients[id]?.pet || '' }));
    },
    restoreClient(id) {
      setClients((cs) => ({ ...cs, [id]: { ...baseClient(cs, id), archivedAt: null } }));
      setSelClient(id);
      toast(t('arc.restored', { pet: clients[id]?.pet || '' }));
    },
    /* For good: notes, phone, photos and history go; only the pet's name stays for past bookings and earnings */
    deleteClient(id) {
      const c = clients[id];
      setClients((cs) => ({ ...cs, [id]: { pet: c?.pet || '', species: c?.species, img: c?.img, owner: c?.owner, size: c?.size, program: '', skills: {}, history: [], payments: [], deletedAt: ymd(new Date()) } }));
      if (selClient === id) setSelClient(null);
      toast(t('arc.deleted', { pet: c?.pet || '' }));
    },
    /* the owner's home address (a house call, a parcel, a dispute): one per owner, written on each of their pets */
    setOwnerAddress(owner, place) {
      setClients((cs) => {
        const all = { ...marketClients, ...cs }; const next = { ...cs };
        Object.entries(all).forEach(([k, c]) => { if (c.owner === owner) next[k] = { ...c, address: place }; });
        return next;
      });
      toast(t(place ? 'gr.addr.saved' : 'gr.addr.removed'));
    },
    updateClient(id, p) {
      setClients((cs) => ({ ...cs, [id]: { ...baseClient(cs, id), ...p } }));
      toast(t('gr.toast.notes'));
    },
    /* "See you tomorrow" message to the owner, once per appointment */
    remind(a, { quiet = false } = {}) {
      const c = petOf(a);
      if (!c) return;
      const date = new Intl.DateTimeFormat(locale, { weekday: 'long', day: 'numeric', month: 'long' }).format(a.start);
      const vars = { pet: c.pet, date, time: hhmm(a.start), salon: core.account.profile.business || proName(user) };
      postToOwner(c.owner, a.id, salon.remindText ? fillRemind(salon.remindText, vars) : t('gr.msg.remind', vars));
      patch(a.id, { reminded: Date.now() });
      if (!quiet) toast(t('gr.toast.reminded', { name: ownerOf(c.owner).name }));
    },
    /* the same services again in N weeks (salon listing → reminders), same time of day */
    rebook(a) {
      const x = new Date(a.start); x.setDate(x.getDate() + 7 * (salon.rebookWeeks || 6));
      core.setModal({ appt: { preset: { client: a.client, services: [...a.services], date: ymd(x), time: hhmm(a.start) } } });
    },
    /* The owner picked a time in the chat: check it again now and confirm → it becomes an appointment (useSyncAccepted) */
    confirmPick(o) {
      const pk = pickOf(o);
      if (!pk) return false;
      const problem = checkSlot(pk.start, pk.end, { jobId: o.jobId });
      if (problem) { toast(t('slot.pickTaken')); return false; }
      const when = `${new Intl.DateTimeFormat(locale, { weekday: 'short', day: 'numeric', month: 'short' }).format(pk.start)}, ${slotTime(pk).slice(0, 5)}`;
      // a direct request whose time was taken: it moves to the picked time and I accept it (the money is frozen then)
      if (o.status === 'invited') {
        // the owner's calendar doesn't know my service lengths: the booking takes what my price list says
        const fit = { start: pk.start, end: new Date(pk.start.getTime() + (minutesOf(o) || 60) * 60e3) };
        invites.retime(o.id, slotPatch(fit));
        if (!core.acceptInvite({ ...o, ...slotPatch(fit) })) return false;
        market.post(o.id, 'pro', t('slot.msgConfirmed', { pet: o.pet, when }));
        return true;
      }
      market.accept(o.id, null, pk);
      market.post(o.id, 'pro', t('slot.msgConfirmed', { pet: o.pet, when }));
      payments.retime(o.id, slotPatch(pk));
      toast(t('slot.toastConfirmed', { pet: o.pet, when }));
      return true;
    },
    /* New free times in the chat (the picked one was taken, or the owner asked for others) */
    proposeTimes(o, text, slots) { market.proposeTimes(o.id, text, slots.map(toSlotJson)); toast(t('slot.toastSent', { name: o.owner })); },
    // "offer other times": the owner gets my calendar again (no hand-picked options)
    openPropose: (o) => { invites.askPick(o.id, t('slot.msgAskPick'), minutesOf(o)); toast(t('slot.toastAskPick', { name: o.owner })); },
    /* a direct request for a time I can't take: the owner chooses another one in my calendar */
    askOwnerPick(o) { invites.askPick(o.id, t('slot.msgAskPick'), minutesOf(o)); toast(t('slot.toastAskPick', { name: o.owner })); },
    saveSalon(v) { setSalon(v); storeSalon(user.id, v); toast(t('sal.saved')); },
    savePrices(p) { setPrices(p); ls.set(userKey(user.id, 'prices'), p); toast(t('gr.toast.prices')); },
    saveHours(h) { setHours(h); ls.set(userKey(user.id, 'hours'), h); toast(t('gr.hours.saved')); },
    openHours: () => core.setModal('hours'),
    openAppt: (state) => core.setModal({ appt: state }),
  };

  // Automatic reminders: the day before, every booked appointment of tomorrow gets one message (if switched on)
  useEffect(() => {
    if (!salon.autoRemind) return;
    const tomorrow = ymd(new Date(Date.now() + 864e5));
    appts.filter((a) => a.status === 'booked' && !a.reminded && ymd(a.start) === tomorrow && clients[a.client])
      .forEach((a) => actions.remind(a, { quiet: true }));
  }, [salon.autoRemind, appts.length]); // eslint-disable-line react-hooks/exhaustive-deps

  const ctx = {
    ...core, ...actions, inviteProblem,
    // never two pets in one slot: accepting a request for a taken time is refused (the dialog already says why)
    acceptInvite: (x, o) => { const pb = inviteProblem(x); if (pb) { core.toast(pb.msg); return false; } return core.acceptInvite(x, o); },
    view, pro: { ...GR, ...core.identity, rating: core.rated.rating, reviews: core.rated.count }, prices, priceList, priceCur, clients, activeClients, appts, bookings: appts, requests, clashOf, checkSlot, hours, selClient, setSelClient, selAppt, setSelAppt,
    weekOffset, setWeekOffset, settings: { radius: ls.get(userKey(user.id, 'radius'), 5) },
    // how far requests are shown (Requests → Nearby, the home page job board); 0 = any distance
    radius: ls.get(userKey(user.id, 'radius'), 5), setRadius: (r) => { ls.set(userKey(user.id, 'radius'), r); setTick((n) => n + 1); },
    weekly: Array(8).fill(0), earnBase: { month: 0, total: 0 }, ratingSplit: core.rated.split,
    salon, proposeSlots: true, slotMinutes: minutesOf, reviewsInProfile: true, listingView: 'listing', listingLabel: 'sal.title',
    grSvc, reviewFilters: ['fullGroom', 'bath', 'deshed', 'nails'], // a review from a PetPals booking carries the market service ('grooming'), not a salon price key: null → the shared name
    reviewLabel: (k) => (prices[k] || t('gr.svc.' + k) !== 'gr.svc.' + k ? grSvc(k) : null),
    singleService: true, reqLeadKey: 'gr.req.lead',
    msgConfig: { emptyKey: 'pro.msg.emptyD',
      // name / photo in the chat head → the owner's profile (pets, my cards, call / write), as in the sitter's cabinet
      onPerson: (c) => core.setModal({ client: c.id }),
      replyPrefix: 'pro.reply.',
      // the chat's dossier: the pet as my client (allergies, my notes) + a new appointment / its card
      dossier: ({ pet, conv }, d) => {
        const live = Object.entries(d.clients).filter(([, c]) => !c.deletedAt && c.pet === pet);
        const hit = live.find(([, c]) => c.owner === conv.id) || (live.length === 1 ? live[0] : null);
        if (!hit) return { actions: [{ icon: 'calendar-plus', label: t('gr.newAppt'), onClick: () => d.openAppt({ preset: { owner: conv.id } }) }] };
        const [id, c] = hit;
        return {
          img: c.img, sub: c.breed,
          blocks: [c.allergies && { title: t('gr.allergies'), text: c.allergies }, c.memo && { title: t('gr.notes'), text: c.memo }],
          actions: [
            !c.archivedAt && { icon: 'calendar-plus', label: t('gr.newAppt'), onClick: () => d.openAppt({ preset: { client: id } }) },
            { icon: 'paw-print', label: t('dash.dos.card'), onClick: () => { d.setSelClient(id); d.go('clients'); } },
          ].filter(Boolean),
        };
      },
      actions: (c) => (
        <button type="button" className="btn btn--primary btn--xs" onClick={() => actions.openAppt({ preset: c?.id ? { owner: c.id } : {} })}>
          <Icon name="calendar-check" size="xs" /> <span>{t('gr.newAppt')}</span>
        </button>
      ),
    },
  };

  const buildSearch = useCallback((q, f, d) => {
    const norm = (s) => String(s ?? '').toLowerCase();
    const out = [];
    const cl = Object.entries(d.activeClients).filter(([, c]) => [c.pet, c.breed, ownerOf(c.owner).name, c.phone, c.allergies, c.memo].map(norm).join(' ').includes(q) || phoneHit(c.phone, q))
      .map(([id, c]) => ({ key: 'cl' + id, icon: 'paw-print', tile: 'tile--secondary', title: c.pet, sub: [c.breed, ownerOf(c.owner).name, phoneHit(c.phone, q) && c.phone].filter(Boolean).join(' · '),
        run: () => { d.setSelClient(id); d.go('clients'); } }));
    if (cl.length) out.push([t('gr.nav.clients'), cl]);
    const ap = d.appts.filter((a) => [d.clients[a.client]?.pet, ownerOf(d.clients[a.client]?.owner).name, ...a.services.map(d.grSvc)].map(norm).join(' ').includes(q))
      .sort((a, b) => a.start - b.start)
      .map((a) => ({ key: 'ap' + a.id, icon: 'calendar-days', tile: 'tile--accent', title: `${d.clients[a.client]?.pet} · ${a.services.map(d.grSvc).join(' + ')}`,
        sub: `${f.shortDate(ymd(a.start))} ${hhmm(a.start)} · ${t('gr.st.' + a.status)}`,
        run: () => {
          const ws = new Date(); ws.setHours(0, 0, 0, 0); ws.setDate(ws.getDate() - ((ws.getDay() + 6) % 7));
          d.setWeekOffset(Math.floor((a.start - ws) / (7 * 864e5))); d.setSelAppt(a.id); d.go('calendar');
        } }));
    if (ap.length) out.push([t('gr.nav.calendar'), ap]);
    const cs = d.convs.filter((c) => norm(c.name).includes(q) || c.msgs.some((m) => norm(m[1]).includes(q)))
      .map((c) => ({ key: 'c' + c.id, icon: 'message-circle', tile: 'tile--accent', title: c.name, sub: c.msgs.at(-1)?.[1] || '',
        run: () => { d.go('messages'); d.openConv(c.id); } }));
    if (cs.length) out.push([t('gr.nav.messages'), cs]);
    return out;
  }, [t]);

  return (
    <ProShell
      ctx={ctx} view={view} tag={t('gr.badge')}
      side={SIDE.map(([v, ic]) => [v, ic, t('gr.nav.' + v)])}
      bottom={BOTTOM.map(([v, ic, k]) => [v, ic, t('gr.navm.' + k)])}
      counts={{ today: core.invites.filter(needsMe).length, requests: core.invites.filter(needsMe).length + core.cancels.length, messages: core.unread }}
      notifs={[]}
      user={{ img: core.account.avatar, name: proName(user), sub: core.rated.rating != null ? `★ ${core.rated.rating} · ${t('pro.reviewsCount', { n: core.rated.count })}` : t('pro.newAccount'), onClick: () => core.go('prices') }}
      search={{ build: buildSearch, placeholderKey: 'gr.search' }}
      extra={EXTRA.map(([v, ic, label, hint]) => [v, ic, t(label), t(hint)])}
      extraModals={<><ClientModal target={core.modal?.client ?? null} onClose={core.closeModal} /><ApptModal state={core.modal?.appt || null} /><HoursModal open={core.modal === 'hours'} /><ProposeModal offerId={core.modal?.propose || null} /></>}
    >
      {view === 'today' && <Today />}
      {view === 'calendar' && <Calendar />}
      {view === 'requests' && <Requests />}
      {view === 'messages' && <Messages />}
      {view === 'clients' && <Clients />}
      {view === 'prices' && <Prices />}
      {view === 'earnings' && <Earnings />}
      {view === 'reviews' && <Reviews />}
      {view === 'listing' && <Listing />}
    </ProShell>
  );
}
