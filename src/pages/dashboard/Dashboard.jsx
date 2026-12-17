/* PetPals — pet-owner dashboard: layout, navigation and all dashboard state.
   Views live in ./views, dialogs in ./modals. Routes: /dashboard/:view */
import { requireReady } from '../../components/ReadyGate.jsx';
import { slotPatch } from '../../lib/slots.js';
import { openPasswordCard } from '../account/PasswordCard.jsx';
import { slotFree } from '../groomer/availability.js';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { checklistOf, jobOpen, market, offerEur, toMsg, unreadOf, useMarket } from '../../lib/market.js';
import { Link, Navigate, useLocation, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { HOME_OF, publicOwner, signOut, userKey, useSession } from '../../lib/users.js';
import { invites } from '../../lib/invites.js';
import { marketCodeOf, rulesOf } from '../../lib/markets.js';
import { ownerRating, reviewOf, reviews, reviewsBy, reviewsOfOwner } from '../../lib/reviews.js';
import { clearAfterAuth, proById, proBySlug, proIdentity, proList, readFavs, readHiddenPros, writeFavs, writeHiddenPros } from '../../lib/pros.js';
import { useI18n, useMeta } from '../../i18n/I18nProvider.jsx';
import { useToast } from '../../components/Toast.jsx';
import Icon from '../../components/Icon.jsx';
import RichText from '../../components/RichText.jsx';
import LangSwitcher from '../../components/LangSwitcher.jsx';
import CurrencySwitcher from '../../components/CurrencySwitcher.jsx';
import { birthFromAge, ls, money as fmtMoney, money2 as fmtMoney2, num as fmtNum, ymd } from '../../lib/utils.js';
import { fuzzGeo, geocode, knownGeo, profileGeo } from '../../lib/geo.js';
import { DEFAULT_AVATAR, SERVICES, SPECIES_PLACEHOLDER, needsMe } from './data.js';
import { Badge, DashContext, reqT, sitterOf } from './shared.jsx';
import OffersModal from './modals/OffersModal.jsx';
import PickTimeModal from './modals/PickTimeModal.jsx';
import GlobalSearch from './GlobalSearch.jsx';
import UserMenu from '../../components/UserMenu.jsx';
import { useAccount } from '../../lib/account.js';
import Overview from './views/Overview.jsx';
import Profile from './views/Profile.jsx';
import Pets from './views/Pets.jsx';
import Requests from './views/Requests.jsx';
import Messages from './views/Messages.jsx';
import Payments from './views/Payments.jsx';
import PetModal from './modals/PetModal.jsx';
import DeletePetModal from './modals/DeletePetModal.jsx';
import RemoveProModal from './modals/RemoveProModal.jsx';
import ProviderProfileModal, { proOfConv, proOfRequest } from './modals/ProviderProfileModal.jsx';
import InviteModal from './modals/InviteModal.jsx';
import { AskModal, ContractModal, FollowUpModal, InsureModal } from './vet/VetModals.jsx';
import { VetCaseModal, VetSide } from './vet/VetCases.jsx';
import { ownerTodo, useVet, vetDue } from '../../lib/vet.js';
import PayModal from './modals/PayModal.jsx';
import ConfirmPayModal from './modals/ConfirmPayModal.jsx';
import { visitLogOf } from '../../lib/visits.js';
import CancelModal from './modals/CancelModal.jsx';
import ReviewModal from './modals/ReviewModal.jsx';
import ChecklistModal from './modals/ChecklistModal.jsx';
import DisputeModal from './modals/DisputeModal.jsx';
import { cardCharged, cardHeld, cardRefund, confirmLeft, paymentOf, payments } from '../../lib/payments.js';
import '../../styles/dashboard.css';
import '../../styles/provider.css'; // marketplace offer cards
import '../../styles/vet.css';

const VIEWS = ['overview', 'profile', 'pets', 'requests', 'messages', 'payments'];
const SIDE_NAV = [
  ['overview', 'layout-dashboard', 'dash.nav.overview'], ['profile', 'user-round', 'dash.nav.profile'], ['pets', 'paw-print', 'dash.nav.pets'],
  ['requests', 'clipboard-list', 'dash.nav.requests'], ['messages', 'messages-square', 'dash.nav.messages'], ['payments', 'credit-card', 'dash.nav.payments'],
];
const BOTTOM_NAV = [
  ['overview', 'layout-dashboard', 'dash.navm.home'], ['pets', 'paw-print', 'dash.navm.pets'], ['requests', 'clipboard-list', 'dash.navm.requests'],
  ['messages', 'messages-square', 'dash.navm.chat'], ['payments', 'credit-card', 'dash.navm.pay'],
];

/* Empty profile of a new owner (the sign-up form fills name, e-mail, phone, city) */
const BLANK_PROFILE = { first: '', last: '', email: '', phone: '', birth: '', langs: '', country: '', city: '', addr: '', zip: '', access: '', emName: '', emPhone: '' };
/* Everything published by every owner, kept per owner: { [ownerId]: [...] } (no backend: this browser is the server) */
/* a vet clinic (offers vet visits): owners describe the problem instead of picking from a price list (lib/vet.js) */
const isVetPro = (p) => !!p?.offers?.vetVisit;
const readMap = (k) => { const v = ls.get(k, {}); return v && !Array.isArray(v) ? v : {}; };

/* Signed-in owners only: others go to their own cabinet, guests to the login page */
/* dialogs that order something: closed until the profile and the pets are filled in (lib/ready.js) */
const ORDER_MODALS = ['invite', 'vetAsk', 'vetFollow', 'payConfirm', 'pickTime'];

export default function Dashboard() {
  const user = useSession();
  const location = useLocation();
  if (!user) return <Navigate to={'/login?next=' + encodeURIComponent(location.pathname + location.search)} replace />;
  if (user.role !== 'owner') return <Navigate to={HOME_OF[user.role]} replace />;
  return <OwnerDashboard key={user.id} user={user} />;
}

function OwnerDashboard({ user }) {
  const { t, locale } = useI18n();
  const uid = user.id;
  const vetStore = useVet();
  // This owner's country: its rules (hours, cancellation…) and the market their requests belong to (lib/markets.js)
  const rules = rulesOf(user);
  const marketCode = marketCodeOf(user);
  useMeta('meta.dash.title');
  const toast = useToast();
  const navigate = useNavigate();
  const { view: rawView } = useParams();
  const view = VIEWS.includes(rawView) ? rawView : 'overview';

  /* ---------- State ---------- */
  // Profile, photo and password are the owner's account (kept in localStorage, see lib/account.js)
  const account = useAccount(uid, { profile: BLANK_PROFILE, avatar: '' });
  const { profile, setProfile, avatar, setAvatar } = account;
  // This owner's pets, requests and cards are kept per account (lib/users.js), so they survive a reload
  const [pets, setPets] = useState(() => ls.get(userKey(uid, 'pets'), [])
    .map(({ age, ...p }) => (p.birth || age == null || age === '' ? p : { ...p, birth: birthFromAge(age) })));
  const [requests, setRequests] = useState(() => ls.get(userKey(uid, 'requests'), []));
  const [convs, setConvs] = useState([]); // (only live chats now: offers and direct chats, see liveConvs)
  const [payMethods, setPayMethods] = useState(() => ls.get(userKey(uid, 'cards'), []));
  const [payHistory, setPayHistory] = useState([]);
  useEffect(() => { ls.set(userKey(uid, 'pets'), pets); }, [pets, uid]);
  useEffect(() => { ls.set(userKey(uid, 'requests'), requests); }, [requests, uid]);
  useEffect(() => { ls.set(userKey(uid, 'cards'), payMethods); }, [payMethods, uid]);
  const [reqTab, setReqTab] = useState('active');
  const [reqPet, setReqPet] = useState(null); // pet chosen in the new-request form
  const [currentConv, setCurrentConv] = useState(null);
  const [threadOpen, setThreadOpen] = useState(false); // mobile: thread instead of list
  const [focusRequest, setFocusRequest] = useState(0); // bump → scroll to the new-request form
  const [scrollPet, setScrollPet] = useState(null); // { i } → scroll to a pet card
  const [modal, setModal] = useState(null); // 'pet' | 'pay' | { cancel: id } | { review: id }
  const [bellOpen, setBellOpen] = useState(false);
  // providers' answers to my reviews I have already opened: { reviewId: replyTs } (an edited answer notifies again)
  const [seenReplies, setSeenReplies] = useState(() => ls.get(userKey(uid, 'seenReplies'), {}));
  const seeReply = (r) => setSeenReplies((s) => { const n = { ...s, [r.id]: r.replyTs }; ls.set(userKey(uid, 'seenReplies'), n); return n; });
  const [favs, setFavs] = useState(() => readFavs(uid)); // favourite providers (slugs, lib/pros.js)
  const [hiddenPros, setHiddenPros] = useState(() => readHiddenPros(uid)); // removed from "My providers"
  const reqSeq = useRef(Date.now()); // unique ids across owners and reloads (offers point at them)
  const mk = useMarket();

  /* ---------- Marketplace: offers from providers on my published requests ---------- */
  const myOffers = useMemo(() => mk.offers.filter((o) => o.reqId != null && requests.some((r) => r.shared && r.id === o.reqId)), [mk, requests]);
  // What the owner sees: a shared request gets its status from the offers on it and from its payment
  // (held → confirmed · provider marked done → awaiting my confirmation · disputed · captured → completed)
  // (a settled dispute: captured minus a refund, or refunded in full → completed, with the resolution on the card)
  const PAY_TO_STATUS = { held: 'confirmed', done: 'awaiting', disputed: 'disputed', captured: 'completed', refunded: 'completed' };
  const [now, setNow] = useState(Date.now); // re-checked every minute (requests expire when they start)
  const requestsView = useMemo(() => requests.map((r) => {
    if (!r.shared || !['searching', 'offers'].includes(r.status)) return r;
    const os = myOffers.filter((o) => o.reqId === r.id);
    const acc = os.find((o) => o.status === 'accepted');
    if (acc) {
      const pay = paymentOf(mk, acc.id);
      return { ...r, status: PAY_TO_STATUS[pay?.status] || 'confirmed', pro: acc.pro, price: pay?.charged ?? offerEur(acc), offerId: acc.id, payment: pay,
        ...(acc.discount ? { discount: acc.discount } : {}) }; // a direct offer the provider accepted with a discount
    }
    // A direct job offer to one provider (not on the job board): waiting for them, or they said no / time ran out
    if (r.private) {
      const inv = os.filter((o) => o.invite).sort((a, b) => b.ts - a.ts)[0];
      if (inv?.status === 'invited') return { ...r, status: 'invited', invitePro: inv.pro, offerId: inv.id, expiresAt: inv.expiresAt };
      return { ...r, status: 'inviteDeclined', invitePro: inv?.pro, offerId: inv?.id, inviteResult: inv?.status === 'expired' ? 'expired' : 'declined',
        declineReason: inv?.declineReason, declineNote: inv?.declineNote };
    }
    // I picked one of the salon's times (money frozen): waiting for the salon to confirm it
    const picked = os.find((o) => o.status === 'pending' && o.pick);
    if (picked) return { ...r, status: 'picked', pro: picked.pro, price: offerEur(picked), offerId: picked.id, payment: paymentOf(mk, picked.id) };
    const pending = os.filter((o) => o.status === 'pending').length;
    // the provider I booked cancelled (market.proCancel): the request is open again — say who, why, and that the money is back
    const pc = os.filter((o) => o.status === 'cancelled' && o.cancelledBy === 'pro').sort((a, b) => b.cancelledAt - a.cancelledAt)[0];
    const proCancel = pc ? { offerId: pc.id, pro: pc.pro, reason: pc.cancelReason, note: pc.cancelNote, at: pc.cancelledAt, refund: paymentOf(mk, pc.id)?.refunded || 0, seen: !!seenReplies['pc:' + pc.id] } : null;
    if (proCancel && !jobOpen(r, now)) return { ...r, status: 'expired', offers: pending, proCancel };
    if (proCancel) return { ...r, status: pending ? 'offers' : 'searching', offers: pending, proCancel };
    // the start passed and nobody was chosen: off the job board, "Expired" in my list
    if (!jobOpen(r, now)) return { ...r, status: 'expired', offers: pending };
    return { ...r, status: pending ? 'offers' : 'searching', offers: pending };
  }), [requests, myOffers, mk, now, seenReplies]); // eslint-disable-line react-hooks/exhaustive-deps

  /* Payment history: escrow payments of my accepted offers (lib/payments.js) + the demo history.
     Rows: [date, service, provider, method, amount, held | paid | refund] */
  const payRows = useMemo(() => {
    const day = (ts) => ymd(new Date(ts));
    const rows = [];
    myOffers.forEach((o) => {
      const p = paymentOf(mk, o.id);
      if (!p) return;
      // card amounts; a bonus that paid part of it is named next to the card (lib/referrals.js)
      const method = p.bonus ? `${p.method} + ${t('ref.bonusShort', { amount: fmtMoney2(locale, p.bonus) })}` : p.method;
      const row = (ts, amount, st) => rows.push({ ts, row: [day(ts), p.svc, p.pro.name, method, amount, st] });
      if (['held', 'done', 'disputed'].includes(p.status)) row(p.heldAt, cardHeld(p), 'held');
      if (p.status === 'captured') row(p.capturedAt, cardCharged(p), 'paid');
      if (p.refunded) row(p.cancelledAt || p.resolvedAt, cardRefund(p), 'refund');
    });
    /* Vet visits (lib/vet.js keeps their money on the case): online — the card hold, the charge, what came back, a late
       cancel / no-show fee; paid at the clinic — the sum I confirmed, marked «at the clinic» */
    vetStore.cases.filter((c) => c.ownerId === uid && c.booking).forEach((c) => {
      const online = c.booking.pay === 'online';
      const who = c.clinic || '';
      const method = online ? c.booking.card || t('vet.m.how.online') : t('vet.m.how.clinic');
      const row = (ts, amount, st) => { if (amount > 0) rows.push({ ts, row: [day(ts), 'vetVisit', who, method, amount, st] }); };
      if (c.status === 'booked' || c.status === 'now') { if (online) row(c.booking.at, c.booking.reserve, 'held'); return; }
      if (c.status === 'closed' && c.settle) {
        if (online) {
          row(c.settle.confirmedAt || c.final.at, c.settle.confirmedAt && !c.settle.extraDue ? c.final.total : c.settle.charged, 'paid');
          row(c.final.at, c.settle.refund, 'refund');
        } else if (c.settle.confirmedAt) row(c.settle.confirmedAt, c.final.total, 'paid');
        return;
      }
      if (c.status === 'cancelled' && online) { row(c.cancelledAt, c.cancelFee || 0, 'paid'); row(c.cancelledAt, c.refund || 0, 'refund'); }
    });
    return rows.sort((a, b) => b.ts - a.ts).map((x) => x.row);
  }, [myOffers, mk, vetStore, t, locale]); // eslint-disable-line react-hooks/exhaustive-deps
  const allPayHistory = useMemo(() => [...payRows, ...payHistory], [payRows, payHistory]);

  // Backend job stand-in: finished jobs the owner didn't answer in time are paid automatically
  // (and direct job offers nobody answered in time expire)
  useEffect(() => {
    const tick = () => { payments.settleDue(); invites.expireDue(); vetDue(); setNow(Date.now()); };
    tick();
    const id = setInterval(tick, 60e3);
    return () => clearInterval(id);
  }, []);
  // Each offer is a live chat with that provider (one I declined stays — its card says so; offers dropped because I chose another one leave)
  // the price in the chat header: per walk / visit / night / session (the offer's amount is the whole job)
  const unitPrice = (o) => {
    const days = Math.max(1, Math.round((new Date((o.to || o.from) + 'T00:00') - new Date(o.from + 'T00:00')) / 864e5) + 1);
    const perDay = Math.max(1, String(o.time || '').split(',').filter((x) => x.trim()).length);
    const [kind, n] = o.svc === 'boarding' || o.budget?.kind === 'night' ? ['night', Math.max(1, days - 1)] : o.svc === 'walking' ? ['walk', days * perDay]
      : o.svc === 'sitting' ? ['visit', days * perDay] : o.svc === 'training' ? ['session', o.plan?.sessions?.length || 1] : ['visit', 1];
    return { amount: Math.round((offerEur(o) / n) * 100) / 100, kind };
  };
  const liveConvs = useMemo(() => myOffers.filter((o) => (o.status !== 'declined' || o.invite || o.chosenOther === undefined) && o.status !== 'void').map((o) => ({
    id: 'm-' + o.id, offerId: o.id, live: true, pro: o.pro, name: proById(o.pro.id)?.name || o.pro.name, img: proById(o.pro.id)?.img || o.pro.img, rating: proById(o.pro.id)?.rating ?? o.pro.rating,
    person: 'p:' + (o.pro.id || o.pro.role), topic: { svc: o.svc, pet: o.pet, from: o.from, to: o.to },
    price: unitPrice(o),
    reqId: o.reqId, online: true, unread: unreadOf(mk, o.id, 'owner'), msgs: (mk.threads[o.id] || []).map((x) => toMsg(x, 'owner')) })).reverse(), [myOffers, mk]);
  // What a chat is about: one of my requests (null = a general question)
  const topicOfReq = (reqId) => { const r = reqId != null && requests.find((x) => x.id === reqId); return r ? { svc: r.svc, pet: r.pet, from: r.from, to: r.to } : null; };
  // Direct chats I started from a provider's profile
  const dmConvs = useMemo(() => Object.values(mk.dms || {}).filter((c) => c.ownerId === uid).map((c) => {
    const p = proById(c.pro.id);
    return {
      id: 'm-' + c.id, offerId: c.id, live: true, pro: c.pro, name: p?.name || c.pro.name, img: p?.img || c.pro.img, rating: p?.rating ?? c.pro.rating,
      price: p?.price || { amount: 0, kind: 'from' }, reqId: c.reqId ?? null, online: true, unread: unreadOf(mk, c.id, 'owner'),
      msgs: (mk.threads[c.id] || []).map((x) => toMsg(x, 'owner')), ts: c.ts,
      person: 'p:' + c.pro.id, topic: topicOfReq(c.reqId),
    };
  }), [mk, uid, requests]); // eslint-disable-line react-hooks/exhaustive-deps
  const allConvs = useMemo(() => [...liveConvs, ...dmConvs, ...convs], [liveConvs, dmConvs, convs]);
  // any shared chat (offer, direct job offer or a chat started from a profile) — messages go through the marketplace
  const liveOf = (convId) => allConvs.find((c) => c.id === convId && c.live);

  /* ---------- Navigation ---------- */
  const go = useCallback((v) => {
    setBellOpen(false);
    navigate('/dashboard/' + (VIEWS.includes(v) ? v : 'overview'));
  }, [navigate]);

  const readConv = useCallback((id) => {
    if (String(id).startsWith('m-')) market.markRead(String(id).slice(2), 'owner');
    setConvs((cs) => cs.map((c) => (c.id === id ? { ...c, unread: 0 } : c)));
  }, []);
  const openConv = useCallback((id) => {
    setCurrentConv(id);
    setThreadOpen(true);
    readConv(id);
  }, [readConv]);
  /* The general (not about a request) chat with the provider of this chat — created when first needed */
  const generalChat = (conv) => (conv?.pro?.id ? 'm-' + market.dm({ id: uid, name: jobPeople({}).owner, img: jobPeople({}).ownerImg }, conv.pro) : null);
  // Keep the open live chat marked as read while new messages arrive
  useEffect(() => {
    if (view === 'messages' && String(currentConv).startsWith('m-')) market.markRead(currentConv.slice(2), 'owner');
  }, [view, currentConv, mk]);

  /* ---------- Bell menu: close on outside click / Escape ---------- */
  const bellRef = useRef(null);
  useEffect(() => {
    if (!bellOpen) return undefined;
    const onClick = (e) => { if (!bellRef.current?.contains(e.target)) setBellOpen(false); };
    const onKey = (e) => { if (e.key === 'Escape') setBellOpen(false); };
    document.addEventListener('click', onClick);
    document.addEventListener('keydown', onKey);
    return () => { document.removeEventListener('click', onClick); document.removeEventListener('keydown', onKey); };
  }, [bellOpen]);

  /* Owner and pet as providers see them on a job (public name, shareable photos) */
  const jobPeople = (r) => {
    const pet = pets.find((p) => p.name === r.pet);
    return {
      petImg: pet?.photos.find((ph) => ph.startsWith('http')) || SPECIES_PLACEHOLDER[pet?.species || 'dog'], species: pet?.species || 'other',
      ownerId: uid, owner: `${profile.first} ${(profile.last || '').charAt(0)}.`.trim(),
      ownerImg: avatar && (!avatar.startsWith('data:') || avatar.length < 150000) ? avatar : DEFAULT_AVATAR, // big uploads aren't shared
    };
  };

  /* ---------- Direct job offers: the owner hears back ---------- */
  const invSeen = useRef(null);
  useEffect(() => {
    const mine = myOffers.filter((o) => o.invite);
    if (invSeen.current) {
      mine.forEach((o) => {
        if (invSeen.current[o.id] === 'invited' && ['accepted', 'declined', 'expired'].includes(o.status)) {
          const key = o.status === 'accepted' && o.discount ? 'acceptedDiscount' : o.status === 'declined' && o.declineReason ? 'declinedReason' : o.status;
          toast(t('dash.toast.inv.' + key, { name: o.pro.name, pet: o.pet, amount: fmtMoney2(locale, o.price), off: fmtMoney2(locale, o.discount || 0), reason: o.declineReason ? t('pro.inv.r.' + o.declineReason) : '' }));
        }
      });
    }
    invSeen.current = Object.fromEntries(mine.map((o) => [o.id, o.status]));
  }, [myOffers]); // eslint-disable-line react-hooks/exhaustive-deps

  /* ---------- Personal link /s/<slug> lands here as ?pro=<slug> → open that profile ---------- */
  const [params, setParams] = useSearchParams();
  // ?invite=<slug> ("Offer a job" on the home page) opens the job-offer form for that provider straight away
  useEffect(() => {
    const key = params.get('invite') ? 'invite' : params.get('pro') ? 'pro' : null;
    if (!key) return;
    const slug = params.get(key);
    clearAfterAuth();
    const p = proBySlug(slug);
    // a vet clinic has no price list to pick from: "Offer a job" = describe the problem to it
    if (p) { if (key === 'invite' && !requireReady()) return; setModal(key === 'invite' ? (isVetPro(p) ? { vetAsk: { clinicId: p.id } } : { invite: { slug } }) : { profile: { slug } }); } else toast(t('dash.pro.notFound'));
    params.delete(key);
    setParams(params, { replace: true });
  }, [params]); // eslint-disable-line react-hooks/exhaustive-deps

  /* My providers: favourites first, then the ones I booked or chat with (lib/pros.js directory),
     without the ones I removed from the list */
  const myPros = useMemo(() => {
    const score = {};
    const add = (p, n) => { if (p) score[p.slug] = (score[p.slug] || 0) + n; };
    requestsView.forEach((r) => add(proOfRequest(r), r.status === 'completed' ? 3 : 1));
    allConvs.forEach((c) => add(proOfConv(c), 1));
    favs.forEach((s) => { score[s] = (score[s] || 0) + 100; });
    const done = (p) => requestsView.filter((r) => r.status === 'completed' && proOfRequest(r)?.slug === p.slug).length;
    return proList().filter((p) => score[p.slug] && !hiddenPros.includes(p.slug)).sort((a, b) => score[b.slug] - score[a.slug])
      .map((p) => ({ ...p, fav: favs.includes(p.slug), done: done(p) }));
  }, [requestsView, allConvs, favs, hiddenPros]);
  const saveHiddenPros = (list) => { setHiddenPros(list); writeHiddenPros(uid, list); };
  // Booked or added to favourites again → back in "My providers"
  const unhidePro = (slug) => { if (slug && hiddenPros.includes(slug)) saveHiddenPros(hiddenPros.filter((s) => s !== slug)); };

  const [geoTick, setGeoTick] = useState(0); // a request address was found on the map → publish again
  /* ---------- Share open requests with the home page job board ----------
     No backend yet, so localStorage is the "server" (same browser only). */
  useEffect(() => {
    ls.set('petpals:ownerRequests', { ...readMap('petpals:ownerRequests'), [uid]: requests.filter((r) => r.shared) });
    // Only requests still looking for someone are open to providers (an accepted offer closes it)
    // (direct job offers to one provider stay private)
    // where the job is: the point picked for the request (AddressPicker), else its address if we know it on the map,
    // else my profile address (lib/geo.js); an address not looked up yet is looked up now and the request is published
    // again with it. Strangers on the job board get the point rounded to ~300 m: the area and the distance, not my door
    // (the exact address goes to the provider whose offer I accept, see provider/Provider.jsx)
    const jobGeo = (r) => fuzzGeo(r.geo || (r.addr && knownGeo(r.addr)) || profileGeo(profile) || null);
    requestsView.filter((r) => r.shared && !r.geo && r.addr && knownGeo(r.addr) === undefined).forEach((r) => geocode(r.addr).then((g) => { if (g) setGeoTick((n) => n + 1); }));
    const own = requestsView.filter((r) => r.shared && !r.private && (r.status === 'searching' || r.status === 'offers')).map((r) => {
      const { petImg: photo, species, owner, ownerImg } = jobPeople(r);
      return {
        id: 'own-' + r.id, ownerId: uid, owner, ownerImg, verified: true,
        pet: r.pet, species, petImg: photo, svc: r.svc, from: r.from, to: r.to, time: r.time,
        where: r.where === 'home' ? 'owner' : 'sitter', geo: jobGeo(r), budget: { amount: r.budget ?? null, kind: r.budgetKind || 'day' }, // amount null = negotiable
        notes: r.notes || '', postedAt: r.postedAt, offers: r.offers || 0, ...(r.reach ? { reach: r.reach } : {}),
        checklist: checklistOf(mk, r.id)?.items || [], // sitters see what the job involves before they respond
        ...(r.services ? { services: r.services, size: r.size, flags: r.flags || [], ...(r.svcNames ? { svcNames: r.svcNames } : {}) } : {}), // grooming: what to do, pet size
      };
    });
    ls.set('petpals:openRequests', { ...readMap('petpals:openRequests'), [uid]: own });
  }, [requestsView, mk.checklists, profile, avatar, geoTick]); // eslint-disable-line react-hooks/exhaustive-deps
  // New name / photo in My profile → providers see it in every chat, offer and booking with me
  useEffect(() => { const me = publicOwner(uid); if (me) market.renameOwner({ id: uid, ...me }); }, [uid, profile.first, profile.last, avatar]);

  /* ---------- Actions ---------- */
  const actions = {
    addPet(pet) { setPets((ps) => [...ps, pet]); },
    /* Replace pet i; a renamed pet keeps its requests and form selection */
    updatePet(i, pet) {
      const oldName = pets[i]?.name;
      setPets((ps) => ps.map((p, k) => (k === i ? pet : p)));
      if (oldName && oldName !== pet.name) {
        setRequests((rs) => rs.map((r) => (r.pet === oldName ? { ...r, pet: pet.name } : r)));
        setReqPet((cur) => (cur === oldName ? pet.name : cur));
      }
    },
    /* Remove pet i (active requests are blocked in the dialog; past ones keep the name as history) */
    removePet(i) {
      const name = pets[i]?.name;
      setPets((ps) => ps.filter((_, k) => k !== i));
      setReqPet((cur) => (cur === name ? null : cur));
    },
    addPetPhotos(i, urls) { setPets((ps) => ps.map((p, k) => (k === i ? { ...p, photos: [...p.photos, ...urls] } : p))); },
    /* checklist: daily care items for the sitter (boarding / sitting), shared through the marketplace */
    publishRequest(data, checklist = []) {
      const r = { id: ++reqSeq.current, market: marketCode, status: 'searching', offers: 0, shared: true, postedAt: Date.now(), ...data };
      if (checklist.length) market.setChecklist(r.id, checklist);
      setRequests((rs) => [r, ...rs]);
      setReqTab('active');
      return r.id;
    },
    /* Cancel a request/booking; a refunded booking also lands in the payment history */
    cancelRequest(r, { reason, note, refund }) {
      // r comes from the view (it may carry the provider of an accepted offer)
      // a published booking: the escrow decides the refund (same terms the dialog showed)
      const terms = r.shared && r.offerId ? (r.status === 'picked' ? payments.release(r.offerId) : payments.cancel(r.offerId)) : null;
      const refundNow = terms ? terms.refund : refund;
      setRequests((rs) => rs.map((x) => (x.id === r.id ? { ...x, status: 'cancelled', reason, note, refund: refundNow, pro: r.pro, price: r.price ?? x.price } : x)));
      if (r.shared) {
        const text = [t('dash.msg.reqCancelledReason', { reason: t('dash.cr.' + reason) }), note].filter(Boolean).join('\n');
        market.cancelRequest(r.id, text, { reason, comment: note });
      }
      // demo bookings (not published) write their refund into the local history; published ones come from the escrow
      if (!r.shared && r.status === 'confirmed' && refund) {
        const def = payMethods.find((m) => m.def);
        const method = def ? (def.wallet ? def.type : `${def.type} •• ${def.last4}`) : '—';
        setPayHistory((h) => [[ymd(new Date()), r.svc, sitterOf(r)?.name || '—', method, refund, 'refund'], ...h]);
      }
    },
    /* Accepting = booking: the price is frozen on the card the owner picked in the confirmation (ConfirmPayModal),
       else the default one. Returns false if there is no card yet. */
    /* My direct request was for a taken time; the salon sent its free times — I pick one (nothing is paid yet:
       the money is frozen when the salon accepts), my request moves to it */
    pickInviteTime(o, slot) {
      if (!slotFree(o.pro.id, o.pro.role, slot.start, slot.end, o.id)) { toast(t('slot.gone')); return; }
      const when = `${new Intl.DateTimeFormat(locale, { weekday: 'short', day: 'numeric', month: 'short' }).format(slot.start)}, ${slotPatch(slot).time.slice(0, 5)}`;
      market.pick(o.id, slot, t('slot.msgPicked', { when }));
      if (o.reqId != null) setRequests((rs) => rs.map((x) => (x.id === o.reqId ? { ...x, ...slotPatch(slot) } : x)));
      toast(t('slot.toastPickedInv', { name: o.pro.name.split(' · ')[0] }));
    },
    acceptOffer(o, chosen, slot = null) {
      const card = chosen || payMethods.find((m) => m.def) || payMethods[0];
      if (!card) { toast(t('dash.toast.needCard')); setModal('pay'); return false; }
      // the salon proposed times: the picked one must still be free right now (someone may have booked it meanwhile)
      if (o.slots?.length || o.askPick) {
        if (!slot) return false;
        if (!slotFree(o.pro.id, o.pro.role, slot.start, slot.end, o.id)) { toast(t('slot.gone')); return 'taken'; }
      }
      const r = requests.find((x) => x.id === o.reqId);
      const day = (iso) => new Intl.DateTimeFormat(locale, { day: 'numeric', month: 'short' }).format(new Date(iso + 'T00:00'));
      const when = slot ? `${day(slotPatch(slot).from)}, ${slotPatch(slot).time.slice(0, 5)}` : r ? `${day(r.from)}, ${String(r.time || '').slice(0, 5)}` : '';
      // a salon's time: the money is frozen now, the pick goes to the salon, which confirms it (lib/slots.js)
      if (slot) market.pick(o.id, slot, t('slot.msgPicked', { when }));
      else market.accept(o.id, t('dash.msg.accepted', { when }));
      // my request moves to the chosen time
      if (slot && r) setRequests((rs) => rs.map((x) => (x.id === r.id ? { ...x, ...slotPatch(slot) } : x)));
      unhidePro(proById(o.pro.id)?.slug);
      const booked = slot ? { ...o, ...slotPatch(slot) } : o; // the escrow holds it for the chosen date / time
      const bonus = payments.authorize(booked, { amount: offerEur(o), method: card.wallet ? card.type : `${card.type} •• ${card.last4}` });
      setReqTab('active');
      if (slot) { toast(t('slot.toastPicked', { name: o.pro.name, amount: fmtMoney2(locale, offerEur(o) - (bonus || 0)) })); return true; }
      toast(bonus
        ? t('ref.toast.accepted', { name: o.pro.name, pet: o.pet, amount: fmtMoney2(locale, offerEur(o) - bonus), bonus: fmtMoney2(locale, bonus) })
        : t('dash.toast.offerAcceptedHeld', { name: o.pro.name, pet: o.pet, amount: fmtMoney2(locale, offerEur(o)) }));
      return true;
    },
    /* The provider marked the job done: the owner confirms (money goes to the provider) … */
    confirmDone(r) {
      if (!r.offerId) return;
      payments.confirm(r.offerId);
      market.post(r.offerId, 'owner', t('dash.msg.confirmed'));
      toast(t('dash.toast.confirmed', { name: r.pro?.name || '' }));
    },
    /* … or reports a problem: the money stays frozen until support resolves it */
    disputeDone(r, text) {
      if (!r.offerId) return;
      payments.dispute(r.offerId, text);
      market.post(r.offerId, 'owner', t('dash.msg.disputed', { text }));
      toast(t('dash.toast.disputed'));
    },
    /* I withdraw my complaint (it was sorted out): the provider gets the full amount */
    withdrawDispute(r) {
      if (!r.offerId || !payments.resolve(r.offerId, { refund: 0, by: 'owner' })) return;
      market.post(r.offerId, 'owner', t('dsp.msg.withdrawn'));
      toast(t('dsp.toast.withdrawn', { name: r.pro?.name || '' }));
    },
    declineOffer(o) { market.decline(o.id); toast(t('dash.toast.offerDeclined')); },
    /* Direct job offer to one provider (lib/invites.js): a private request + an invite they accept or decline.
       Nothing is charged now; the price is held on the default card when they accept. Returns false without a card. */
    sendInvite(p, data, checklist = []) {
      const card = payMethods.find((m) => m.def) || payMethods[0];
      if (!card) { toast(t('dash.toast.needCard')); setModal('pay'); return false; }
      const id = ++reqSeq.current;
      const r = { id, market: marketCode, status: 'searching', offers: 0, shared: true, private: true, postedAt: Date.now(), ...data };
      if (checklist.length) market.setChecklist(id, checklist);
      const job = {
        id: 'own-' + id, reqId: id, market: marketCode, ...jobPeople(r), pet: r.pet, svc: r.svc, from: r.from, to: r.to, time: r.time,
        where: r.where === 'home' ? 'owner' : 'sitter', budget: { amount: r.budget, kind: 'total' }, notes: r.notes,
        ...(r.services ? { services: r.services, size: r.size, flags: r.flags || [], ...(r.svcNames ? { svcNames: r.svcNames } : {}) } : {}),
      };
      const when = `${new Intl.DateTimeFormat(locale, { day: 'numeric', month: 'short' }).format(new Date(r.from + 'T00:00'))}, ${r.time}`;
      invites.send(job, proIdentity(p), {
        price: r.budget, method: card.wallet ? card.type : `${card.type} •• ${card.last4}`,
        text: [t('dash.inv.msg', { svc: t(SERVICES[r.svc].key), pet: r.pet, when, price: fmtMoney2(locale, r.budget) }), r.notes].filter(Boolean).join('\n'),
      });
      setRequests((rs) => [r, ...rs]);
      unhidePro(p.slug);
      setReqTab('active');
      toast(t('dash.toast.invSent', { name: p.name, h: rules.inviteHours }));
      return true;
    },
    /* The provider said no / didn't answer: the same request goes on the job board for everyone */
    /* "Got it" on a booking the provider cancelled: off the decision list and the bell */
    seeProCancel(r) { if (r.proCancel) seeReply({ id: 'pc:' + r.proCancel.offerId, replyTs: r.proCancel.at }); },
    publishInvited(r) {
      setRequests((rs) => rs.map((x) => (x.id === r.id ? { ...x, private: false, postedAt: Date.now() } : x)));
      toast(reqT(t, r.svc, 'published'));
    },
    toggleFav(p) {
      const on = !favs.includes(p.slug);
      const next = on ? [...favs, p.slug] : favs.filter((s) => s !== p.slug);
      setFavs(next);
      writeFavs(uid, next);
      if (on) unhidePro(p.slug);
      toast(t(on ? 'dash.toast.favAdded' : 'dash.toast.favRemoved', { name: p.name }));
    },
    /* Remove from "My providers" (and favourites); chats, bookings and reviews stay */
    removePro(p) {
      if (favs.includes(p.slug)) { const next = favs.filter((s) => s !== p.slug); setFavs(next); writeFavs(uid, next); }
      saveHiddenPros([...new Set([...hiddenPros, p.slug])]);
      toast(t('dash.toast.proRemoved', { name: p.name }));
    },
    /* Open (or start) a chat with a directory provider */
    messagePro(p) {
      const existing = allConvs.find((c) => proOfConv(c)?.slug === p.slug);
      const id = existing ? existing.id : 'm-' + market.dm({ id: uid, name: jobPeople({}).owner, img: jobPeople({}).ownerImg }, proIdentity(p));
      go('messages');
      setTimeout(() => openConv(id), 0);
    },
    saveReview(id, review) {
      setRequests((rs) => rs.map((r) => (r.id === id ? { ...r, review } : r)));
      // a booking with a real provider: they get the review and their rating changes (lib/reviews.js)
      const r = requestsView.find((x) => x.id === id);
      const offer = r?.offerId && mk.offers.find((o) => o.id === r.offerId);
      if (offer) { const me = jobPeople({}); reviews.add(offer, { id: uid, name: me.owner, img: me.ownerImg }, review); }
      setReqTab('past');
    },
    sendMessage(convId, msg) {
      const live = liveOf(convId);
      if (live) { market.post(live.offerId, 'owner', msg[1], msg[4]); return; }
      setConvs((cs) => cs.map((c) => (c.id === convId ? { ...c, msgs: [...c.msgs, msg] } : c)));
    },
    receiveMessage(convId, msg, isOpen) {
      setConvs((cs) => cs.map((c) => (c.id === convId ? { ...c, msgs: [...c.msgs, msg], unread: isOpen ? c.unread : c.unread + 1 } : c)));
    },
  };

  const ctx = {
    t, toast, go, view, rules, uid, memberSince: user.createdAt || null, account, profile, setProfile, avatar, setAvatar, pets, requests: requestsView, setRequests, convs: allConvs, payMethods, setPayMethods,
    offersFor: (reqId) => myOffers.filter((o) => o.reqId === reqId), openOffers: (reqId) => setModal({ offers: reqId }),
    checklistOf: (reqId) => checklistOf(mk, reqId), openChecklist: (reqId) => setModal({ checklist: reqId }),
    saveChecklist(reqId, items) { market.setChecklist(reqId, items); toast(t('dash.cl.saved')); },
    payHistory: allPayHistory, openDispute: (id) => setModal({ dispute: id }), reqTab, setReqTab, reqPet, setReqPet, currentConv, openConv, readConv, generalChat, threadOpen, setThreadOpen,
    focusRequest, requestNew: () => { go('requests'); setFocusRequest((n) => n + 1); },
    scrollPet, setScrollPet,
    openModal: (m) => { if (m && typeof m === 'object' && ORDER_MODALS.some((k) => m[k] != null) && !requireReady()) return; setModal(m); }, closeModal: () => setModal(null),
    // the add-card dialog opened from the booking confirmation goes back to it once the card is saved / closed
    afterCard: () => setModal((m) => m?.back || null),
    offersAll: myOffers, // offers on my requests (the booking confirmation reads the chosen one)
    marketOffer: (id) => mk.offers.find((o) => o.id === id && (o.ownerId == null || o.ownerId === uid)) || null, // any of mine by id (direct offers too)
    openCancel: (id) => {
      // the sitter has confirmed the pet arrived: the stay is running, no cancelling
      const r = requests.find((x) => x.id === id);
      const o = r?.offerId ? mk.offers.find((x) => x.id === r.offerId) : null;
      if (o?.checkedInAt) { toast(t('dash.inLockToast', { pet: r.pet })); return; }
      setModal({ cancel: id });
    }, openReview: (id) => setModal({ review: id }),
    openEditPet: (i) => setModal({ editPet: i }),
    openDeletePet: (i) => setModal({ deletePet: i }),
    openRemovePro: (slug) => setModal({ removePro: slug }),
    /* provider profile / direct job offer: { slug } of the directory (lib/pros.js) and/or the chat it came from */
    openProfile: ({ slug, convId } = {}) => setModal({ profile: { slug, convId } }),
    openInvite: (slug, convId) => { if (!requireReady()) return; const p = proBySlug(slug); setModal(isVetPro(p) ? { vetAsk: { clinicId: p.id } } : { invite: { slug, convId } }); },
    /* vet clinics (lib/vet.js): describe a problem, sign a plan, buy insurance */
    openVetAsk: (clinicId, pet) => { if (requireReady()) setModal({ vetAsk: { clinicId, pet } }); },
    /* "Vet" in the new request form: the problem goes to every clinic nearby (views/AskFields.jsx) */
    requestVet: () => navigate('/dashboard/requests?svc=vetVisit'),
    openVetPlan: (clinicId, planId) => setModal({ vetPlan: { clinicId, planId } }),
    openVetIns: (clinicId, pet) => setModal({ vetIns: { clinicId, pet } }),
    favs, myPros,
    replyOf: (offerId) => reviewOf(mk, offerId)?.reply || null, // the provider's public answer to my review
    myReviewsOf: (proId) => reviewsBy(mk, uid, proId), // my reviews of one provider (+ their answers) — their profile
    myRating: ownerRating(mk, uid), // how providers rated me (My profile card)
    myOwnerReviews: reviewsOfOwner(mk, uid), // what providers wrote about me (My profile → reviews)
    visitLog: (offerId) => visitLogOf(mk, offerId), // when the provider started / finished each visit
    ...actions,
  };

  const unread = allConvs.reduce((s, c) => s + c.unread, 0);
  // requests that can't move on without me (choose an offer, confirm a finished job, republish) — badge on «Requests»
  const needMe = requestsView.filter(needsMe).length + vetStore.cases.filter((c) => c.ownerId === uid && ownerTodo(c)).length;
  const ownerRated = ownerRating(mk, uid); // the account button's second line: my rating from sitters, else "Pet owner"
  const fullName = `${profile.first} ${profile.last}`;

  /* Notifications: real events first (new offers, unread provider messages), then the demo ones */
  const money = (n) => fmtMoney(locale, n);
  const f2date = (iso) => new Intl.DateTimeFormat(locale, { day: 'numeric', month: 'short' }).format(new Date(iso + 'T00:00'));
  const notifs = [
    // a provider answered (or changed their answer to) one of my reviews → their profile, where my review + answer are
    ...reviewsBy(mk, uid).filter((r) => r.reply && r.replyTs && seenReplies[r.id] !== r.replyTs).sort((a, b) => b.replyTs - a.replyTs).slice(0, 3).map((r) => ({
      key: 'rp' + r.id, icon: 'reply', tile: 'tile--accent', html: t('dash.nReply', { name: proById(r.pro.id)?.name || r.pro.name, text: r.reply.slice(0, 60) }),
      time: new Intl.DateTimeFormat(locale, { day: 'numeric', month: 'short' }).format(r.replyTs),
      onClick: () => { seeReply(r); const slug = proById(r.pro.id)?.slug; if (slug) setModal({ profile: { slug } }); },
    })),
    // a provider rated me after a job (reviews go both ways) → my profile, where my rating is
    ...reviewsOfOwner(mk, uid).filter((r) => !seenReplies['orv:' + r.id]).slice(0, 2).map((r) => ({
      key: 'rpo' + r.id, icon: 'star', tile: 'tile--accent', html: t('cab.orv.nOwner', { name: r.pro.name, n: r.rating }),
      time: new Intl.DateTimeFormat(locale, { day: 'numeric', month: 'short' }).format(r.ts),
      onClick: () => { seeReply({ id: 'orv:' + r.id, replyTs: r.ts }); go('profile'); setTimeout(() => document.querySelector('.acc-card__revs')?.click(), 250); },
    })),
    // the provider says a job is done → confirm (pays them) or report a problem
    ...requestsView.filter((r) => r.status === 'awaiting').map((r) => ({
      key: 'd' + r.id, icon: 'check-check', tile: 'tile--accent', html: t('dash.nDone', { name: r.pro?.name || '', pet: r.pet }),
      time: t('dash.pay.autoIn', { h: confirmLeft(r.payment) }), onClick: () => { setReqTab('active'); go('requests'); },
    })),
    // a direct job offer was declined / ran out → publish it for everyone
    ...requestsView.filter((r) => r.status === 'inviteDeclined').map((r) => ({
      key: 'i' + r.id, icon: 'hand-heart', tile: 'tile--muted',
      html: t(r.inviteResult === 'expired' ? 'dash.nInvExpired' : 'dash.nInvDeclined', { name: r.invitePro?.name || '', pet: r.pet }),
      time: f2date(r.from), onClick: () => { setReqTab('active'); go('requests'); },
    })),
    // the provider I booked cancelled: money back, the request is open again
    ...requestsView.filter((r) => r.proCancel && !r.proCancel.seen).map((r) => ({
      key: 'pc' + r.id, icon: 'calendar-x', tile: 'tile--muted', html: t('dash.nProCancel', { name: r.proCancel.pro.name, pet: r.pet, reason: t('pro.bc.r.' + r.proCancel.reason) }),
      time: new Intl.DateTimeFormat(locale, { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }).format(r.proCancel.at), onClick: () => { setReqTab('active'); go('overview'); },
    })),
    // a provider said no to my request, with their reason
    ...myOffers.filter((o) => o.status === 'refused' && !o.invite).sort((a, b) => b.ts - a.ts).slice(0, 2).map((o) => ({
      key: 'x' + o.id, icon: 'x-circle', tile: 'tile--muted', html: t('dash.nRefused', { name: o.pro.name, pet: o.pet, reason: t('pro.inv.r.' + o.refuseReason) }),
      time: new Intl.DateTimeFormat(locale, { hour: '2-digit', minute: '2-digit' }).format(o.ts), onClick: () => { go('requests'); setModal({ offers: o.reqId }); },
    })),
    ...myOffers.filter((o) => o.status === 'pending').slice(-3).reverse().map((o) => ({
      key: 'o' + o.id, icon: 'hand-heart', tile: 'tile--secondary', html: t('dash.nOffer', { name: o.pro.name, pet: o.pet, price: money(offerEur(o)) }),
      time: new Intl.DateTimeFormat(locale, { hour: '2-digit', minute: '2-digit' }).format(o.ts), onClick: () => { go('requests'); setModal({ offers: o.reqId }); },
    })),
    ...[...liveConvs, ...dmConvs].filter((c) => c.unread).slice(0, 2).map((c) => ({
      key: 'm' + c.id, icon: 'message-circle', tile: 'tile--accent', html: t('dash.nMsg', { name: c.name, text: (c.msgs.at(-1)?.[1] || '📷').slice(0, 60) }),
      time: c.msgs.at(-1)?.[3] || '', onClick: () => { go('messages'); openConv(c.id); },
    })),
    // a vet clinic answered with an estimate / closed the visit and the bill waits for my OK
    ...vetStore.cases.filter((c) => c.ownerId === uid && ownerTodo(c)).slice(0, 2).map((c) => ({
      key: 'v' + c.id + c.status, icon: 'stethoscope', tile: 'tile--accent', html: t(c.status === 'est' ? 'vet.n.est' : 'vet.n.bill', { name: c.clinic, pet: c.pet.name }),
      time: '', onClick: () => setModal({ vetCase: c.id }),
    })),
  ].slice(0, 6);
  // answers to my reviews and providers' ratings of me count as new too
  const hasNew = notifs.some((n) => n.key.startsWith('rp')) || myOffers.some((o) => o.status === 'pending') || liveConvs.some((c) => c.unread) || dmConvs.some((c) => c.unread) || requestsView.some((r) => r.status === 'awaiting' || r.status === 'inviteDeclined');

  return (
    <DashContext.Provider value={ctx}>
      <div className="dash">
        {/* ================= SIDEBAR (desktop) ================= */}
        <aside className="dash-side">
          <Link to="/" className="logo" aria-label={t('nav.home')}>
            <span className="logo__mark"><Icon name="paw-print" /></span>
            <span className="logo__text">PetPals</span>
          </Link>
          <nav className="dash-side__nav">
            {SIDE_NAV.map(([v, ic, key]) => (
              <button key={v} type="button" className="dash-link" aria-current={view === v ? 'page' : undefined} onClick={() => go(v)}>
                <Icon name={ic} /> <span>{t(key)}</span>
                {v === 'pets' && <> <Badge n={pets.length} muted /></>}
                {v === 'messages' && <> <Badge n={unread} /></>}
                {v === 'requests' && <> <Badge n={needMe} amber /></>}
              </button>
            ))}
          </nav>
          <div className="dash-side__foot">
            <VetSide />
            <Link to="/login" className="dash-link" onClick={signOut}><Icon name="log-out" /> <span>{t('dash.nav.logout')}</span></Link>
          </div>
        </aside>

        {/* ================= MAIN ================= */}
        <div className="dash-main">
          <header className="dash-top">
            <div className="dash-top__inner">
              <Link to="/" className="logo__mark logo__mark--mobile" aria-label={t('nav.home')}><Icon name="paw-print" /></Link>
              <GlobalSearch />
              <div className="dash-top__actions">
                <LangSwitcher />
                <CurrencySwitcher />
                <div className="dash-bell" ref={bellRef}>
                  <button type="button" className="icon-btn icon-btn--plain" aria-label={t('dash.notifs')} aria-expanded={bellOpen} aria-controls="bellMenu"
                    onClick={() => setBellOpen((o) => !o)}>
                    <Icon name="bell" />{hasNew && <span className="dash-bell__dot" />}
                  </button>
                  <div id="bellMenu" className="card card--line dash-menu" hidden={!bellOpen}>
                    <p className="dash-menu__title">{t('dash.notifs')}</p>
                    {notifs.map((n) => (
                      <button key={n.key} type="button" className="dash-notif" onClick={() => { setBellOpen(false); n.onClick(); }}>
                        <span className={`tile ${n.tile}`}><Icon name={n.icon} size="sm" /></span>
                        <span><RichText text={n.html} /><small>{n.time}</small></span>
                      </button>
                    ))}
                  </div>
                </div>
                <UserMenu img={avatar} name={fullName} onProfile={() => go('profile')}
                  sub={ownerRated.rating != null ? `★ ${fmtNum(locale, ownerRated.rating, 1)} · ${t('cab.orv.fromPros', { n: ownerRated.count })}` : t('own.role')}
                  onPassword={() => { go('profile'); openPasswordCard(); }} />
              </div>
            </div>
          </header>

          <main className="dash-content">
            {view === 'overview' && <Overview />}
            {view === 'profile' && <Profile />}
            {view === 'pets' && <Pets />}
            {view === 'requests' && <Requests />}
            {view === 'messages' && <Messages />}
            {view === 'payments' && <Payments />}
          </main>
        </div>
      </div>

      {/* ================= MOBILE BOTTOM NAV ================= */}
      <nav className="dash-bottom" aria-label="Dashboard">
        {BOTTOM_NAV.map(([v, ic, key]) => (
          <button key={v} type="button" aria-current={view === v ? 'page' : undefined} onClick={() => go(v)}>
            <Icon name={ic} /><span>{t(key)}</span>{v === 'messages' && <Badge n={unread} />}{v === 'requests' && <Badge n={needMe} amber />}
          </button>
        ))}
      </nav>

      <PetModal open={modal === 'pet' || modal?.editPet != null} editIndex={modal?.editPet ?? null} />
      <DeletePetModal index={modal?.deletePet ?? null} />
      <RemoveProModal slug={modal?.removePro ?? null} />
      <ProviderProfileModal target={modal?.profile ?? null} />
      <InviteModal target={modal?.invite ?? null} />
      <AskModal target={modal?.vetAsk ?? null} />
      <FollowUpModal id={modal?.vetFollow ?? null} />
      <VetCaseModal id={modal?.vetCase ?? null} />
      <ContractModal target={modal?.vetPlan ?? null} />
      <InsureModal target={modal?.vetIns ?? null} />
      <PayModal open={modal === 'pay' || !!modal?.pay} />
      <ConfirmPayModal offerId={modal?.payConfirm ?? null} preset={modal?.slot || null} />
      <CancelModal id={modal?.cancel ?? null} />
      <ReviewModal id={modal?.review ?? null} />
      <OffersModal reqId={modal?.offers ?? null} />
      <PickTimeModal id={modal?.pickTime ?? null} />
      <ChecklistModal reqId={modal?.checklist ?? null} />
      <DisputeModal id={modal?.dispute ?? null} />
    </DashContext.Provider>
  );
}
