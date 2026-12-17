/* Shared core for the "pro" panels (provider, groomer, trainer):
   - useProCore(): availability, chats, open requests (job board), offers, earnings, reviews, days off, dialogs
   - ProShell: sidebar, top bar (search, language, notifications, user), mobile bottom nav, dialogs
   - useSyncAccepted(): turns offers the owner accepted into the panel's own bookings / appointments / sessions
   Offers, their status and the chats with owners go through the shared marketplace (src/lib/market.js),
   so the owner dashboard, the panels and the home page job board always agree. */
import { requireReady } from '../../components/ReadyGate.jsx';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { openPasswordCard } from '../account/PasswordCard.jsx';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { useI18n } from '../../i18n/I18nProvider.jsx';
import { useToast } from '../../components/Toast.jsx';
import Icon from '../../components/Icon.jsx';
import RichText from '../../components/RichText.jsx';
import LangSwitcher from '../../components/LangSwitcher.jsx';
import { ls, money2, toEur, ymd } from '../../lib/utils.js';
import { checklistOf, market, readMarket, offerEur, offerStatusKey, sameProvider, toMsg, unreadOf, useMarket, isOwnJob } from '../../lib/market.js';
import { netOf, paymentOf, payments } from '../../lib/payments.js';
import { isAccepting, setAccepting } from '../../lib/pros.js';
import { rulesOf } from '../../lib/markets.js';
import { invites } from '../../lib/invites.js';
import { vetDue } from '../../lib/vet.js';
import { ratingOf, reviews as reviewsApi, reviewsFor } from '../../lib/reviews.js';
import Invites, { needsMe } from './Invites.jsx';
import ResolveModal from './ResolveModal.jsx';
import { Badge, DashContext } from '../dashboard/shared.jsx';
import GlobalSearch from '../dashboard/GlobalSearch.jsx';
import { AvailCard, hhmm, ownerOf, readOwnerJobs } from './shared.jsx';
import { OWNERS } from './data.js';
import { CancelBookingModal, CloseDatesModal, OfferModal, PayoutMethodModal, PayoutModal, RefuseModal } from './modals.jsx';
import { readAccount, useAccount } from '../../lib/account.js';
import { displayName, shareableImg } from '../../lib/personas.js';
import { publicOwner, readUsers, signOut, userById } from '../../lib/users.js';
import UserMenu from '../../components/UserMenu.jsx';
import AccountView from '../account/AccountView.jsx';
import { distKm, profileGeo } from '../../lib/geo.js';

const nowTime = () => hhmm(new Date());
const isMarketId = (id) => String(id).startsWith('m-');
/* Phone from the owner's profile (their account, lib/account.js) — shared once they booked me */
const ownerPhone = (x) => (x.ownerId ? readAccount(x.ownerId).profile?.phone || '' : '');
const priceKind = (o) => (o.budget?.kind === 'night' ? 'night' : o.svc === 'walking' ? 'walk' : o.svc === 'training' ? 'session' : 'visit');

/* Clients in the demo history of the demo cabinets who are real accounts now: messages to them go to their dashboard.
   The other demo clients (David, Sara, …) have no account — their chats are read-only examples. */
const REAL_CLIENTS = { annakim: 'anna.kim@petpals.test', emily: 'emily@petpals.test' };
const realClient = (key) => (REAL_CLIENTS[key] ? readUsers().find((u) => u.email === REAL_CLIENTS[key]) || null : (key && userById(key)) || null);
/** The owner's account id behind a client key of the cabinet: 'm-<offer or chat id>' (marketplace) or a demo client
    with an account (Anna Kim, Emily); null for demo clients without one */
export function clientIdOf(key, mk) {
  const k = String(key || '');
  if (k.startsWith('m-')) {
    const id = k.slice(2);
    return mk.offers.find((x) => String(x.id) === id)?.ownerId || mk.dms?.[id]?.ownerId || null;
  }
  return realClient(k)?.id || null;
}

/* What a chat started from the job board is about: the owner's request (shared through localStorage) */
function topicOfOwnerReq(reqId) {
  if (reqId == null) return null;
  const v = ls.get('petpals:ownerRequests', {});
  const r = (Array.isArray(v) ? v : Object.values(v || {}).flat()).find((x) => x.id === reqId);
  return r ? { svc: r.svc, pet: r.pet, from: r.from, to: r.to } : null;
}

/* Job-like object for an offer whose request is no longer open (accepted elsewhere or cancelled) */
const jobFromOffer = (o) => ({
  id: o.jobId, owner: o.owner, ownerImg: o.ownerImg, pet: o.pet, petImg: o.petImg, species: o.species, svc: o.svc,
  from: o.from, to: o.to, time: o.time, where: o.where, budget: o.budget, postedAt: o.ts, offers: 0, notes: '',
  services: o.services, size: o.size, flags: o.flags, svcNames: o.svcNames,
});

/**
 * @param {object} o
 * @param {string} o.base           route prefix, e.g. '/sitter'
 * @param {string[]} o.views        allowed views; the first one is the default
 * @param {string} o.storage        localStorage prefix for days off / hidden requests
 * @param {object} o.me             this panel's identity { role, name, img, rating } (signs offers)
 * @param {Function} o.convs        initial chats factory
 * @param {Function} o.reviews      initial reviews factory
 * @param {Function} o.transactions initial transactions factory
 * @param {string} o.defaultConv    chat opened first
 * @param {Function} [o.jobFilter]  which open requests this panel sees
 * @param {object} o.convPrice      price shown in a newly created chat ({ amount, kind })
 */
export function useProCore(o) {
  const { t, locale } = useI18n();
  const toast = useToast();
  // Signed-in provider: profile, photo, password (My profile)
  const account = useAccount(o.me.id, o.account);
  // The rules of this provider's country: fee, payout methods, hours to confirm… (lib/markets.js)
  const rules = useMemo(() => rulesOf(userById(o.me.id)), [o.me.id]);
  const navigate = useNavigate();
  const { pathname } = useLocation();
  const mk = useMarket();

  const [available, setAvailable] = useState(() => isAccepting(o.me.id)); // saved: off hides me from the search
  // Chats with clients who have no account (salon walk-ins, demo clients) are kept in this browser too:
  // messages sent to them (reminders, photos, "done") used to vanish on a reload
  const [convs, setConvs] = useState(() => { const v = ls.get(o.storage + ':convs', null); return Array.isArray(v) ? v : (typeof o.convs === 'function' ? o.convs() : o.convs); });
  useEffect(() => { ls.set(o.storage + ':convs', convs); }, [convs]); // eslint-disable-line react-hooks/exhaustive-deps
  const [reviews, setReviews] = useState(o.reviews);
  // Demo income (no owner request behind it), kept in this browser so it survives a reload
  // (o.transactions is a factory of demo rows; a saved value is used only if it is a real list)
  const [transactions, setTransactions] = useState(() => {
    const saved = ls.get(o.storage + ':tx', null);
    if (Array.isArray(saved)) return saved;
    return typeof o.transactions === 'function' ? o.transactions() : o.transactions;
  });
  useEffect(() => { ls.set(o.storage + ':tx', transactions); }, [transactions, o.storage]);
  const [blocked, setBlocked] = useState(() => ls.get(o.storage + ':blocked', []));
  const [hiddenJobs, setHiddenJobs] = useState(() => ls.get(o.storage + ':hidden', []));
  const [ownerJobs, setOwnerJobs] = useState(readOwnerJobs);
  // direct job offers I have opened (their card was on screen) — the rest are marked "new" in Requests and in the chat
  const [seenInv, setSeenInv] = useState(() => ls.get(o.storage + ':seenInv', []));
  const markSeen = (id) => setSeenInv((xs) => { if (xs.includes(id)) return xs; const n = [...xs, id]; ls.set(o.storage + ':seenInv', n); return n; });
  const [focusInv, setFocusInv] = useState(null); // the offer to scroll to when Requests opens from a chat message
  const [reqTab, setReqTab] = useState(null); // tab the Requests page opens on (null = it decides: direct offers waiting → "For me", else "Nearby")
  const [currentConv, setCurrentConv] = useState(o.defaultConv);
  const [threadOpen, setThreadOpen] = useState(false);
  const [modal, setModal] = useState(null); // { offer: jobId } | 'close' | 'payout' | panel-specific
  const [bellOpen, setBellOpen] = useState(false);
  const [fresh, setFresh] = useState(0); // money earned this session (adds to weekly stats)

  // Requests owners publish in their dashboard show up live (other tab → 'storage' event; same tab → on mount)
  useEffect(() => {
    const onStorage = (e) => { if (e.key === 'petpals:openRequests') setOwnerJobs(readOwnerJobs()); };
    window.addEventListener('storage', onStorage);
    return () => window.removeEventListener('storage', onStorage);
  }, []);
  useEffect(() => { ls.set(o.storage + ':blocked', blocked); }, [blocked, o.storage]);
  useEffect(() => { ls.set(o.storage + ':hidden', hiddenJobs); }, [hiddenJobs, o.storage]);

  /* ---------- Marketplace: my offers ---------- */
  // Who I am for owners: the name / photo from My profile
  const meName = displayName(account.profile) || o.me.name;
  const meImg = shareableImg(account.avatar, o.me.img);
  const me = useMemo(() => ({ ...o.me, name: meName, img: meImg }), [o.me, meName, meImg]);
  useEffect(() => { market.renamePro(me); }, [me]);
  // Name / photo / salon for the panel views (greeting, "how owners see you" card…)
  const identity = useMemo(() => ({
    first: account.profile.first, last: account.profile.last, img: account.avatar,
    ...(account.profile.business ? { salon: account.profile.business } : {}),
  }), [account.profile, account.avatar]);
  const myOffers = useMemo(() => mk.offers.filter((x) => sameProvider(x.pro, me)), [mk, me]);
  // Owners of my offers become known chat partners (ownerOf('m-<offerId>') works everywhere)
  // The owner's phone is shared only once they accepted my offer on their own request (demo owners have none)
  myOffers.forEach((x) => {
    OWNERS['m-' + x.id] = { name: x.owner, img: x.ownerImg, phone: x.status === 'accepted' && x.reqId != null ? ownerPhone(x) : '' };
  });
  const offerOf = (j) => myOffers.filter((x) => x.jobId === j.id && x.status !== 'void').sort((a, b) => b.ts - a.ts)[0] || null;

  const jobFilter = o.jobFilter;
  // "Make an offer" on the home page job board (groomer / trainer) lands here with the job: open its offer dialog
  const [handoff] = useState(() => ls.get('petpals:openOffer', null)); // removed once used (not here: StrictMode runs this twice)
  // how far each request is from my address (My profile); unknown until both addresses are on the map
  const myGeo = useMemo(() => profileGeo(account.profile), [account.profile]);
  const allJobs = useMemo(() => {
    const withDist = (j) => ({ ...j, dist: j.geo && myGeo ? distKm(myGeo, j.geo) : null });
    // every owner's open requests, newest first (storage keeps them per owner, so a fresh one could land at the end and miss the 2 on Today)
    const posted = (j) => (typeof j.postedAt === 'number' ? j.postedAt : Date.parse(j.postedAt) || 0);
    const feed = ownerJobs.map(withDist).sort((a, b) => posted(b) - posted(a));
    const gone = myOffers.filter((x) => !x.invite && !feed.some((j) => j.id === x.jobId)).map(jobFromOffer).map(withDist);
    // the feed: what fits this panel (and my listing); jobs I already offered on stay whatever I changed since
    // a request with the owner's reach (training: 5–50 km) goes only to providers within it
    const inReach = (j) => !j.reach || j.dist == null || j.dist <= j.reach;
    return [...feed.filter((j) => (!jobFilter || jobFilter(j)) && inReach(j)), ...gone].map((j) => {
      // Owner requests already carry the live offer count; demo ones add the marketplace offers.
      // The owner's checklist is read live (it can be edited after publishing, and accepted jobs leave the feed)
      if (isOwnJob(j.id)) return { ...j, checklist: checklistOf(mk, Number(String(j.id).slice(4)))?.items || [] };
      const extra = mk.offers.filter((x) => x.jobId === j.id && !['cancelled', 'refused', 'void'].includes(x.status)).length;
      return { ...j, offers: (j.offers || 0) + extra };
    });
  }, [ownerJobs, myOffers, mk, jobFilter, myGeo]);
  const handed = useRef(false);
  useEffect(() => {
    // the feed may load a moment later: open the dialog once the job is there
    if (handoff == null || handed.current) return;
    if (!allJobs.some((j) => String(j.id) === String(handoff))) { if (allJobs.length) ls.del('petpals:openOffer'); return; } // taken / gone
    handed.current = true;
    ls.del('petpals:openOffer');
    if (requireReady()) setModal({ offer: allJobs.find((j) => String(j.id) === String(handoff)).id });
  }, [handoff, allJobs]);
  // refused by me (with a reason the owner sees) → "Hidden"; offer sent → "Sent"
  const jobState = (j) => { const x = offerOf(j); return x?.status === 'refused' ? 'hidden' : x ? 'sent' : hiddenJobs.includes(j.id) ? 'hidden' : 'new'; };
  const newJobs = allJobs.filter((j) => jobState(j) === 'new');
  /* Earnings from owners' requests come from the escrow (lib/payments.js), net of the PetPals fee.
     Row: [date, svc, owner, amount, held | awaiting | disputed | pending (= available) | paid] */
  const payRows = useMemo(() => myOffers.map((x) => paymentOf(mk, x.id)).filter((p) => p && p.status !== 'refunded').map((p) => {
    const st = p.paidOutAt ? 'paid' : { held: 'held', done: 'awaiting', disputed: 'disputed', captured: 'pending' }[p.status];
    return { ts: p.paidOutAt || p.capturedAt || p.doneAt || p.heldAt, row: [ymd(new Date(p.capturedAt || p.doneAt || p.heldAt)), p.svc, 'm-' + p.offerId, p.net ?? netOf(p.amount, rulesOf(p)), st] };
  }).sort((a, b) => b.ts - a.ts).map((x) => x.row), [myOffers, mk]);
  const allTx = useMemo(() => [...payRows, ...transactions], [payRows, transactions]);
  const pending = allTx.filter((x) => x[4] === 'pending').reduce((s, x) => s + x[3], 0);
  // Backend job stand-in: jobs the owner didn't confirm within the window are paid automatically
  // (and direct job offers I didn't answer in time expire)
  useEffect(() => {
    const tick = () => { payments.settleDue(); invites.expireDue(); vetDue(); };
    tick();
    const id = setInterval(tick, 60e3);
    return () => clearInterval(id);
  }, []);
  // Direct job offers waiting for my answer (newest first)
  const myInvites = useMemo(() => myOffers.filter((x) => x.invite && x.status === 'invited').sort((a, b) => b.ts - a.ts), [myOffers]);

  // Reviews: owners' reviews of my bookings (shared, newest first) + the cabinet's own history
  const ownerReviews = useMemo(() => reviewsFor(mk, me).sort((a, b) => b.ts - a.ts).map((r) => ({
    id: 'mr-' + r.id, reviewId: r.id, ownerName: r.owner, ownerImg: r.ownerImg, svc: r.svc, rating: r.rating, date: r.date, text: r.text || '', reply: r.reply, live: true, ownerId: r.ownerId || null,
  })), [mk, me]);
  const allReviews = useMemo(() => [...ownerReviews, ...reviews], [ownerReviews, reviews]);
  // my rating: from the reviews owners left (demo cabinets' history reviews are stored the same way)
  const rated = useMemo(() => ratingOf(null, reviewsFor(mk, me)), [mk, me]); // only reviews that exist

  // Chats: one live chat per offer (shared with the owner dashboard) + the panel's demo chats
  const marketConvs = useMemo(() => myOffers.slice().sort((a, b) => b.ts - a.ts).map((x) => ({
    id: 'm-' + x.id, offerId: x.id, live: !x.demo, name: publicOwner(x.ownerId)?.name || x.owner, img: publicOwner(x.ownerId)?.img || x.ownerImg, rating: undefined, // owners have no rating
    person: 'o:' + (x.ownerId || x.owner), ownerId: x.ownerId || null, topic: { svc: x.svc, pet: x.pet, from: x.from, to: x.to },
    price: { amount: x.plan?.sessions?.length ? Math.round((offerEur(x) / x.plan.sessions.length) * 100) / 100 : offerEur(x), kind: priceKind(x) }, reqId: null, online: true, unread: unreadOf(mk, x.id, 'pro'),
    msgs: (mk.threads[x.id] || []).map((m) => toMsg(m, 'pro')),
  })), [myOffers, mk]);
  // Chats owners started with me from my profile (no request yet)
  const dmConvs = useMemo(() => Object.values(mk.dms || {}).filter((c) => sameProvider(c.pro, me)).map((c) => {
    OWNERS['m-' + c.id] = { name: c.owner, img: c.ownerImg, phone: '' };
    return {
      id: 'm-' + c.id, offerId: c.id, live: true, name: publicOwner(c.ownerId)?.name || c.owner, img: publicOwner(c.ownerId)?.img || c.ownerImg, rating: undefined, price: null, reqId: null, online: true,
      unread: unreadOf(mk, c.id, 'pro'), msgs: (mk.threads[c.id] || []).map((m) => toMsg(m, 'pro')),
      person: 'o:' + c.ownerId, ownerId: c.ownerId, topic: topicOfOwnerReq(c.reqId),
    };
  }), [mk, me]); // eslint-disable-line react-hooks/exhaustive-deps
  // chats made earlier for clients typed in by hand reached nobody: not listed (the visits keep their photos)
  const allConvs = useMemo(() => [...marketConvs, ...dmConvs, ...convs.filter((c) => !(c.demoClient && !isMarketId(c.id) && !realClient(c.id)))], [marketConvs, dmConvs, convs]);
  const unread = allConvs.reduce((s, c) => s + c.unread, 0);

  // "Anna cancelled the request for Mochi: the pet is ill"
  const cancelText = (x) => (x.cancelReason
    ? t('pro.toast.cancelledReason', { name: x.owner, pet: x.pet, reason: t('dash.cr.' + x.cancelReason) })
    : t('pro.toast.offer.cancelled', { name: x.owner, pet: x.pet }));
  // Owners' cancellations of the last 7 days I haven't dismissed (bookings vanish from the schedule — this says why)
  const [seenCancels, setSeenCancels] = useState(() => ls.get(o.storage + ':seenCancels', []));
  const cancels = useMemo(() => myOffers
    .filter((x) => x.status === 'cancelled' && x.cancelledBy !== 'pro' && x.cancelledAt && Date.now() - x.cancelledAt < 7 * 864e5 && !seenCancels.includes(x.id))
    .sort((a, b) => b.cancelledAt - a.cancelledAt), [myOffers, seenCancels]);

  // Toast when an owner answers one of my offers while I'm in the panel
  const seen = useRef(null);
  useEffect(() => {
    const now = Object.fromEntries(myOffers.map((x) => [x.id, x.status]));
    if (seen.current) {
      myOffers.forEach((x) => {
        const before = seen.current[x.id];
        if (x.invite) {
          // a new direct job offer; the owner cancelling one I accepted (my own answers need no toast)
          if (!before && x.status === 'invited') toast(t('pro.toast.invNew', { name: x.owner, pet: x.pet }));
          else if (before && before !== x.status && x.status === 'cancelled') toast(cancelText(x));
          return;
        }
        if (before && before !== x.status && x.status === 'cancelled') { if (x.cancelledBy !== 'pro') toast(cancelText(x)); return; }
        if (before && before !== x.status && !['pending', 'refused', 'void'].includes(x.status)) {
          toast(t('pro.toast.offer.' + offerStatusKey(mk, x), { name: x.owner, pet: x.pet }));
        }
      });
    }
    seen.current = now;
  }, [myOffers]); // eslint-disable-line react-hooks/exhaustive-deps

  const go = useCallback((v) => {
    setBellOpen(false);
    navigate(o.base + '/' + (o.views.includes(v) ? v : o.views[0]));
  }, [navigate, o.base, o.views]);

  /* ---------- Chat ---------- */
  const readConv = useCallback((id) => {
    if (isMarketId(id)) market.markRead(String(id).slice(2), 'pro');
    setConvs((cs) => cs.map((c) => (c.id === id ? { ...c, unread: 0 } : c)));
  }, []);
  const openConv = useCallback((id) => {
    setCurrentConv(id);
    setThreadOpen(true);
    readConv(id);
  }, [readConv]);
  /* The general (not about a request) chat with the owner of this chat — created when first needed */
  const generalChat = (conv) => (conv?.ownerId ? 'm-' + market.dm({ id: conv.ownerId, name: conv.name, img: conv.img }, me) : null);
  /* A client from my history who has an account → our shared chat (the same one they see in their dashboard) */
  function chatWithClient(ownerId) {
    const u = realClient(ownerId);
    if (!u) return null;
    const p = readAccount(u.id).profile || {};
    return 'm-' + market.dm({ id: u.id, name: `${p.first || ''} ${(p.last || '').charAt(0)}.`.trim(), img: readAccount(u.id).avatar || ownerOf(ownerId).img }, me);
  }
  /* A client typed in by hand (no PetPals account behind it): there is nobody to write to — no chat is made,
     their card keeps only the pet's history and the visits; contact is by phone */
  const isOffline = (ownerId) => ownerId != null && ownerId !== '' && !isMarketId(ownerId) && !realClient(ownerId);
  function ensureConv(ownerId, reqId) {
    if (isMarketId(ownerId)) return;
    setConvs((cs) => (cs.some((c) => c.id === ownerId) ? cs : [...cs, {
      id: ownerId, name: ownerOf(ownerId).name, img: ownerOf(ownerId).img, rating: 4.8,
      price: o.convPrice, reqId, unread: 0, online: false, msgs: [], demoClient: true, // no account: messages can't reach anyone
    }]));
  }
  function messageOwner(ownerId, reqId) {
    if (isOffline(ownerId)) { toast(t('pro.msg.offline')); return; }
    const target = isMarketId(ownerId) ? ownerId : chatWithClient(ownerId) || ownerId;
    if (target === ownerId) ensureConv(ownerId, reqId);
    go('messages');
    setTimeout(() => openConv(target), 0);
  }
  /* Message to an owner: owners with an account get it in their dashboard, demo clients only in the local example chat */
  function postToOwner(ownerId, reqId, text, img) {
    if (isOffline(ownerId)) return; // no account: the photos / statuses stay in the visit history only
    if (isMarketId(ownerId)) { market.post(String(ownerId).slice(2), 'pro', text, img); return; }
    const chat = chatWithClient(ownerId);
    if (chat) { market.post(chat.slice(2), 'pro', text, img); return; }
    ensureConv(ownerId, reqId);
    setConvs((cs) => cs.map((c) => (c.id === ownerId ? { ...c, msgs: [...c.msgs, ['me', text, ymd(new Date()), nowTime(), img]] } : c)));
  }
  /* status: 'pending' = paid through PetPals, waits for my payout · 'direct' = the client paid me directly (cash, card, transfer) */
  function addIncome(svc, owner, amount, status = 'pending', date = ymd(new Date())) {
    setTransactions((tx) => [[date, svc, owner, amount, status], ...tx]);
    if (status === 'pending') setFresh((n) => n + amount);
  }

  // Keep the open live chat marked as read while new messages arrive — only while Messages is on screen:
  // a chat opened earlier must light up again when the owner writes while I'm in another section
  const inMessages = pathname.replace(/\/$/, '') === o.base + '/messages';
  useEffect(() => { if (inMessages && isMarketId(currentConv)) market.markRead(String(currentConv).slice(2), 'pro'); }, [inMessages, currentConv, mk]);

  /* Notifications from the marketplace: owner answers and unread messages (dates as people read them: "5 дек.") */
  const day = (iso) => (iso ? new Intl.DateTimeFormat(locale, { day: 'numeric', month: 'short' }).format(new Date(String(iso).slice(0, 10) + 'T12:00')) : '');
  const marketNotifs = [
    // an owner reported a problem with a finished job: settle it (ResolveModal)
    ...myOffers.map((x) => paymentOf(mk, x.id)).filter((p) => p?.status === 'disputed').map((p) => ({
      icon: 'alert-triangle', tile: 'tile--muted', html: t('dsp.nPro', { name: p.owner, pet: p.pet, text: String(p.dispute?.text || '').slice(0, 60) }),
      time: day(new Date(p.dispute?.at || Date.now()).toISOString()), onClick: () => setModal({ resolve: p.offerId }),
    })),
    ...ownerReviews.filter((r) => Date.now() - new Date(r.date + 'T00:00').getTime() < 3 * 864e5).slice(0, 2).map((r) => ({
      icon: 'star', tile: 'tile--accent', html: t('pro.nReview', { name: r.ownerName, n: r.rating }), time: day(r.date), onClick: () => go('reviews'),
    })),
    ...myInvites.map((x) => ({
      icon: 'hand-heart', tile: 'tile--primary', html: t('pro.nInvite', { name: x.owner, pet: x.pet }), time: day(x.from),
      onClick: () => go('requests'),
    })),
    ...cancels.map((x) => ({
      icon: 'calendar-x', tile: 'tile--muted', html: x.cancelReason
        ? t('pro.nCancelledReason', { name: x.owner, pet: x.pet, reason: t('dash.cr.' + x.cancelReason) })
        : t('pro.nOffer.cancelled', { name: x.owner, pet: x.pet }),
      time: day(x.from), onClick: () => go(o.views[0]),
    })),
    ...myOffers.filter((x) => !['pending', 'cancelled', 'refused', 'void'].includes(x.status) && !x.invite).sort((a, b) => b.ts - a.ts).slice(0, 3).map((x) => ({
      icon: x.status === 'accepted' ? 'check' : x.status === 'declined' ? 'x' : 'x-circle',
      tile: x.status === 'accepted' ? 'tile--accent' : 'tile--muted',
      html: t('pro.nOffer.' + offerStatusKey(mk, x), { name: x.owner, pet: x.pet }), time: day(x.from),
      onClick: () => { setReqTab(x.status === 'accepted' ? 'accepted' : 'closed'); go(o.views.includes('requests') ? 'requests' : o.views[0]); },
    })),
    ...[...marketConvs, ...dmConvs].filter((c) => c.unread).slice(0, 2).map((c) => ({
      icon: 'message-circle', tile: 'tile--accent', html: t('pro.nMsg', { name: c.name, text: (c.msgs.at(-1)?.[1] || '📷').slice(0, 60) }),
      time: c.msgs.at(-1)?.[3] || '', onClick: () => { go('messages'); openConv(c.id); },
    })),
  ];

  const f2 = (n) => money2(locale, n);
  return {
    t, toast, go, me, mk, account, rules, identity, available, convs: allConvs, setConvs, reviews: allReviews, rated, transactions: allTx, blocked, allJobs, newJobs, jobState, offerOf, myOffers,
    reqTab, setReqTab, pending, fresh, unread, currentConv, openConv, readConv, generalChat, threadOpen, setThreadOpen, messageOwner, postToOwner, addIncome, isOffline,
    modal, setModal, bellOpen, setBellOpen, marketNotifs,
    openOffer: (id) => { if (requireReady()) setModal({ offer: id }); }, openClose: () => setModal('close'), openPayout: () => setModal('payout'), openBank: () => setModal('bank'),
    closeModal: () => setModal(null),
    invites: myInvites, homeView: o.views[0], cancels,
    seenInv, markSeen, focusInv, setFocusInv,
    /* "Open the request" in a chat message: the right tab of Requests, scrolled to that offer */
    openInvite: (id) => {
      const x = readMarket().offers.find((y) => y.id === id);
      setReqTab(!x || x.status === 'invited' ? 'new' : x.status === 'accepted' ? 'accepted' : 'closed');
      setFocusInv(id); markSeen(id); setThreadOpen(false); go(o.views.includes('requests') ? 'requests' : o.views[0]);
    },
    dismissCancel(id) { setSeenCancels((list) => { const next = [...list, id]; ls.set(o.storage + ':seenCancels', next); return next; }); },
    /* Direct job offers: accepting holds the owner's money and puts the job into my schedule (useSyncAccepted) */
    /* discount: EUR off the price (optional); note: a message to the owner */
    acceptInvite(x, { discount = 0, note = '' } = {}) {
      if (!requireReady()) return false;
      const total = Math.round((x.price - discount) * 100) / 100;
      const msgText = [discount > 0 ? t('pro.inv.msgYesDiscount', { off: money2(locale, discount), total: money2(locale, total) }) : t('pro.inv.msgYes'), note].filter(Boolean).join('\n');
      if (!invites.accept(x.id, msgText, discount)) return false;
      toast(t('pro.toast.invAccepted', { name: x.owner, pet: x.pet }));
      return true;
    },
    /* reason: one of DECLINE_REASONS (lib/invites.js) + an optional comment — both reach the owner */
    declineInvite(x, { reason, note = '' }) {
      const msgText = [t('pro.inv.msgNoReason', { reason: t('pro.inv.r.' + reason) }), note].filter(Boolean).join('\n');
      if (!invites.decline(x.id, msgText, reason, note)) return false;
      toast(t('pro.toast.invDeclined', { name: x.owner }));
      return true;
    },
    toggleAvailable() {
      setAvailable(!available);
      setAccepting(o.me.id, !available);
      toast(t(available ? 'pro.toast.availOff' : 'pro.toast.availOn'));
    },
    /* amount + cur: exactly what the provider wants to receive, in the currency they chose */
    sendOffer(job, { msg, amount, cur, slots = null, plan = null, askPick = false, len = null }) {
      const id = market.offer(job, me, { price: toEur(amount, cur), amount: Number(amount), cur, msg, slots, plan, askPick, len });
      ls.set('petpals:sentOffers', [...new Set([...ls.get('petpals:sentOffers', []), job.id])]);
      setCurrentConv('m-' + id);
      toast(t('jobs.toastOffer', { name: job.owner }));
    },
    hideJob(id) { setHiddenJobs((h) => [...new Set([...h, id])]); toast(t('pro.toast.hidden')); },
    /* "Decline" on a request / "Cancel" on my pending offer: a dialog asks why (the owner gets the comment) */
    openRefuse: (id) => setModal({ refuse: id }),
    /* I can't do a booking after all: a reason for the owner, the whole amount goes back to them, the request opens again */
    openCancelBooking: (offerId) => setModal({ proCancel: offerId }),
    cancelBooking(offerId, { reason, note }) {
      const x = myOffers.find((y) => y.id === offerId);
      if (!x) return false;
      const text = [t('pro.bc.msg', { reason: t('pro.bc.r.' + reason) }), note].filter(Boolean).join('\n');
      if (!market.proCancel(offerId, { reason, note, text })) return false;
      payments.release(offerId);
      toast(t('pro.bc.toast', { name: x.owner }));
      return true;
    },
    refuseJob(job, { reason, note }) {
      const pending = offerOf(job)?.status === 'pending';
      const text = [t(pending ? 'pro.refuse.msgWithdraw' : 'pro.refuse.msg', { reason: t('pro.inv.r.' + reason) }), note].filter(Boolean).join('\n');
      if (!market.refuse(job, me, { reason, note, text })) return false;
      toast(t(pending ? 'pro.toast.withdrawn' : 'pro.toast.refused', { name: job.owner }));
      return true;
    },
    restoreJob(id) {
      const x = myOffers.find((o) => o.jobId === id && o.status === 'refused');
      if (x) market.unrefuse(x.id);
      setHiddenJobs((h) => h.filter((y) => y !== id));
      toast(t('pro.toast.restored'));
    },
    toggleDay(iso, label) {
      const off = blocked.includes(iso);
      setBlocked(off ? blocked.filter((x) => x !== iso) : [...blocked, iso]);
      toast(t(off ? 'pro.toast.dayOn' : 'pro.toast.dayOff', { date: label }));
    },
    closeDates(days) {
      setBlocked((b) => [...new Set([...b, ...days])]);
      toast(t('pro.toast.closed', { n: days.length }));
    },
    withdraw() {
      if (!account.payout) { setModal('bank'); return; } // nowhere to send the money yet
      const net = Math.round(pending * 0.99 * 100) / 100; // instant payout: 1 % on top of the platform fee
      payments.payout(me);
      setTransactions((tx) => tx.map((x) => (x[4] === 'pending' ? [x[0], x[1], x[2], x[3], 'paid'] : x)));
      toast(t('pro.toast.withdrawn', { amount: f2(net) }));
    },
    /* I finished a job from an owner's request: the owner confirms it (or it's paid automatically after the market's confirmHours) */
    completeOffer(offerId) {
      if (!payments.markDone(offerId)) return false;
      market.post(offerId, 'pro', t('pro.msg.markedDone'));
      toast(t('pro.toast.markedDone', { h: rules.confirmHours }));
      return true;
    },
    replyReview(id, text) {
      if (String(id).startsWith('mr-')) reviewsApi.reply(String(id).slice(3), text); // the owner sees my reply
      else setReviews((rs) => rs.map((r) => (r.id === id ? { ...r, reply: text } : r)));
      toast(t('pro.toast.replied'));
    },
    sendMessage(convId, msg) {
      if (isMarketId(convId)) { market.post(String(convId).slice(2), 'pro', msg[1], msg[4]); return; }
      setConvs((cs) => cs.map((c) => (c.id === convId ? { ...c, msgs: [...c.msgs, msg] } : c)));
    },
    /* Demo replies; for demo-owner offers the reply is stored in the marketplace thread */
    receiveMessage(convId, msg, isOpen) {
      if (isMarketId(convId)) { market.post(String(convId).slice(2), 'owner', msg[1]); if (isOpen) market.markRead(String(convId).slice(2), 'pro'); return; }
      setConvs((cs) => cs.map((c) => (c.id === convId ? { ...c, msgs: [...c.msgs, msg], unread: isOpen ? c.unread : c.unread + 1 } : c)));
    },
  };
}

/**
 * Adds an item to the panel's list for every offer the owner accepted (once, tagged with offerId)
 * and removes items whose request the owner cancelled afterwards.
 */
/** A salon's client / a trainer's student from an owner's booking: one card per owner and pet, however many bookings */
export const clientKeyOf = (x) => (x.ownerId ? `m-${x.ownerId}:${x.pet}` : 'm-' + x.id);

/* finalStatus(payment): the item's status once the job is handed over (default 'done'; a salon: 'paid' once the money is captured) */
export function useSyncAccepted(core, setList, toItem, finalStatus = () => 'done') {
  useEffect(() => {
    const accepted = core.myOffers.filter((x) => x.status === 'accepted');
    const cancelled = new Set(core.myOffers.filter((x) => x.status === 'cancelled').map((x) => x.id));
    // the job is already handed over (I marked it done → the owner confirms / disputes / it was paid):
    // the list is rebuilt from the offers on every visit, so it must not come back as upcoming
    const finished = (offerId) => { const p = paymentOf(core.mk, offerId); return !!p && p.status !== 'held'; };
    setList((prev) => {
      let next = prev.filter((x) => !x.offerId || !cancelled.has(x.offerId));
      // toItem may return several items for one offer (a sitter's walks / visits, one per day and time)
      accepted.forEach((x) => { if (!next.some((it) => it.offerId === x.id)) next = [...next, ...[].concat(toItem(x, next))]; });
      next = next.map((it) => { if (!it.offerId || !finished(it.offerId)) return it; const st = finalStatus(paymentOf(core.mk, it.offerId)); return it.status === st || it.status === 'paid' || (it.status === 'done' && st === 'done') ? it : { ...it, status: st }; });
      return next.length === prev.length && next.every((it, i) => it === prev[i]) ? prev : next;
    });
  }, [core.myOffers, core.mk.payments]); // eslint-disable-line react-hooks/exhaustive-deps
}

/** An accepted offer whose job is still ahead or running (not handed over to the owner yet) */
export const stillRunning = (mk, x) => { const p = paymentOf(mk, x.id); return !p || p.status === 'held'; };

/** The walks / visits of an offer: every day from – to × every time of the day ("09:00–09:30, 18:00–18:30").
    → [{ start, end }] in time order; one item for a single walk / visit on a single day */
export function offerSlots(x) {
  const times = String(x.time || '').split(',').map((s) => s.trim()).filter(Boolean)
    .map((s) => s.split(/[–-]/).map((v) => v.trim().slice(0, 5))).filter(([a]) => /^\d{2}:\d{2}$/.test(a || ''));
  if (!times.length) return [offerTimes(x)];
  const days = [];
  for (let d = new Date(x.from + 'T00:00'); d <= new Date((x.to || x.from) + 'T00:00') && days.length < 62; d.setDate(d.getDate() + 1)) days.push(new Date(d));
  const iso = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  return days.flatMap((d) => times.map(([a, b]) => {
    const start = new Date(`${iso(d)}T${a}`);
    let end = b && /^\d{2}:\d{2}$/.test(b) ? new Date(`${iso(d)}T${b}`) : new Date(start.getTime() + 60 * 60e3);
    if (!(end > start)) end = new Date(start.getTime() + 60 * 60e3);
    return { start, end };
  })).sort((p, q) => p.start - q.start);
}

/** Start / end Date of an offer's request ('HH:MM–HH:MM' time range) */
export function offerTimes(x, fallbackMin = 60) {
  // no time given (grooming "any time that day"), or a broken one: 10:00 that day — never an invalid date
  const hm = (v) => (/^\d\d:\d\d$/.test(String(v || '').trim().slice(0, 5)) ? String(v).trim().slice(0, 5) : null);
  const [r1, r2] = String(x.time || '').split(/[–-]/);
  const t1 = hm(r1) || '10:00', t2 = hm(r2);
  let start = new Date(`${x.from}T${t1}`);
  if (Number.isNaN(start.getTime())) { start = new Date(); start.setHours(10, 0, 0, 0); }
  let end = t2 ? new Date(`${x.to || x.from}T${t2}`) : new Date(start.getTime() + fallbackMin * 60e3);
  if (!(end > start)) end = new Date(start.getTime() + fallbackMin * 60e3);
  return { start, end };
}

/**
 * Panel chrome. props:
 *  ctx (context value) · view · tag (sidebar badge text) · side [[view, icon, label]] · bottom [[view, icon, label]]
 *  counts {view: n} · mutedCounts [views] · notifs [{icon, tile, html, time, onClick}] · user {img, name, sub, onClick}
 *  search {build, placeholderKey} · extraModals (node) · className
 */
/* menuExtra: quick links shown only in the top-right account menu (already in the sidebar, e.g. the clinic's profile)
   extra: sections that are not in the sidebar but belong to the account ([[view, icon, label]], e.g. a sitter's
   "My listing"): in the avatar menu and the phone's "More"; "My profile" stays highlighted while one is open */
export function ProShell({ ctx, view, tag, side, bottom, counts, mutedCounts = [], notifs, user, search, extraModals, extra = [], menuExtra = [], className = '', children }) {
  const { t, currency, setCurrency } = useI18n();
  const bellRef = useRef(null);
  const { bellOpen, setBellOpen } = ctx;
  const [moreOpen, setMoreOpen] = useState(false);
  // sections that are only in "More" on phones: highlight it when one of them is open, sum their counters
  const inBottom = bottom.slice(0, 4).map(([v]) => v);
  const inMore = !inBottom.includes(view);
  const moreCount = side.filter(([v]) => !inBottom.includes(v) && !mutedCounts.includes(v)).reduce((s, [v]) => s + (counts[v] || 0), 0);
  useEffect(() => { if (!moreOpen) return undefined; const k = (e) => { if (e.key === 'Escape') setMoreOpen(false); }; document.addEventListener('keydown', k); return () => document.removeEventListener('keydown', k); }, [moreOpen]);
  /* A pro earns, prices and is paid out in their country's currency: the cabinet always shows that one
     (no currency switch here — converting their own money into another currency only confused) */
  const marketCur = ctx.rules?.currency;
  useEffect(() => { if (marketCur && currency !== marketCur) setCurrency(marketCur); }, [marketCur]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (!bellOpen) return undefined;
    const onClick = (e) => { if (!bellRef.current?.contains(e.target)) setBellOpen(false); };
    const onKey = (e) => { if (e.key === 'Escape') setBellOpen(false); };
    document.addEventListener('click', onClick);
    document.addEventListener('keydown', onKey);
    return () => { document.removeEventListener('click', onClick); document.removeEventListener('keydown', onKey); };
  }, [bellOpen, setBellOpen]);

  const offerJob = ctx.modal?.offer != null ? ctx.allJobs.find((j) => j.id === ctx.modal.offer) : null;
  const refuseJob = ctx.modal?.refuse != null ? ctx.allJobs.find((j) => j.id === ctx.modal.refuse) : null;
  // Real events (owner answers, unread chats) first, then the panel's own notifications
  const allNotifs = [...(ctx.marketNotifs || []), ...notifs].slice(0, 5);
  const hasNew = (ctx.marketNotifs || []).length > 0 || ctx.invites.some(needsMe) || ctx.unread > 0 || ctx.newJobs.length > 0;

  return (
    <DashContext.Provider value={ctx}>
      <div className={`dash pro ${className}`.trim()}>
        <aside className="dash-side">
          <Link to="/" className="logo" aria-label={t('nav.home')}>
            <span className="logo__mark"><Icon name="paw-print" /></span>
            <span className="logo__text">PetPals</span>
            <span className="pro-tag">{tag}</span>
          </Link>
          <nav className="dash-side__nav">
            {side.map(([v, ic, label]) => (
              <button key={v} type="button" className="dash-link" aria-current={view === v ? 'page' : undefined} onClick={() => ctx.go(v)}>
                <Icon name={ic} /> <span>{label}</span>
                {counts[v] != null && <> <Badge n={counts[v]} muted={mutedCounts.includes(v)} /></>}
              </button>
            ))}
          </nav>
          <div className="dash-side__foot">
            <AvailCard />
            <button type="button" className="dash-link" aria-current={view === 'profile' || extra.some(([v]) => v === view) ? 'page' : undefined} onClick={() => ctx.go('profile')}><Icon name="user-round" /> <span>{t(ctx.profileLabel || 'acc.profile')}</span></button>
            <Link to="/login" className="dash-link" onClick={signOut}><Icon name="log-out" /> <span>{t('pro.nav.logout')}</span></Link>
          </div>
        </aside>

        <div className="dash-main">
          <header className="dash-top">
            <div className="dash-top__inner">
              <Link to="/" className="logo__mark logo__mark--mobile" aria-label={t('nav.home')}><Icon name="paw-print" /></Link>
              <GlobalSearch build={search.build} placeholderKey={search.placeholderKey} />
              <div className="dash-top__actions">
                <LangSwitcher />
                <div className="dash-bell" ref={bellRef}>
                  <button type="button" className="icon-btn icon-btn--plain" aria-label={t('pro.notifs')} aria-expanded={bellOpen} onClick={() => setBellOpen((x) => !x)}>
                    <Icon name="bell" />{hasNew && <span className="dash-bell__dot" />}
                  </button>
                  <div className="card card--line dash-menu" hidden={!bellOpen}>
                    <p className="dash-menu__title">{t('pro.notifs')}</p>
                    {allNotifs.map((n, i) => (
                      <button key={i} type="button" className="dash-notif" onClick={() => { setBellOpen(false); n.onClick(); }}>
                        <span className={`tile ${n.tile}`}><Icon name={n.icon} size="sm" /></span>
                        <span><RichText text={n.html} /><small>{n.time}</small></span>
                      </button>
                    ))}
                  </div>
                </div>
                <UserMenu img={ctx.account.avatar} sub={user.sub} extra={[...menuExtra, ...extra].map(([v, ic, label, hint]) => [v, ic, label, () => ctx.go(v), hint])}
                  status={{ on: ctx.available, label: t(ctx.available ? 'pro.avail.title' : 'pro.avail.off') }}
                  name={[`${ctx.account.profile.first} ${ctx.account.profile.last}`.trim(), ctx.account.profile.business].filter(Boolean).join(' · ')}
                  onProfile={() => ctx.go('profile')} profileLabel={ctx.profileLabel}
                  onPassword={() => { ctx.go('profile'); openPasswordCard(); }} />
              </div>
            </div>
          </header>
          <main className="dash-content">{view === 'profile' ? <AccountView business={'business' in ctx.account.profile} /> : <>{view === ctx.homeView && <Invites />}{children}</>}</main>
        </div>
      </div>

      {/* Phones: four main sections + "More" — a sheet with every section of the sidebar, My profile and log out */}
      <nav className="dash-bottom" aria-label="Menu">
        {bottom.slice(0, 4).map(([v, ic, label]) => (
          <button key={v} type="button" aria-current={view === v ? 'page' : undefined} onClick={() => ctx.go(v)}>
            <Icon name={ic} /><span>{label}</span>{counts[v] != null && <Badge n={counts[v]} />}
          </button>
        ))}
        <button type="button" aria-expanded={moreOpen} aria-current={inMore ? 'page' : undefined} onClick={() => setMoreOpen(true)}>
          <Icon name="menu" /><span>{t('pro.navm.more')}</span>{moreCount > 0 && <Badge n={moreCount} />}
        </button>
      </nav>
      <div className={`pro-more${moreOpen ? ' is-open' : ''}`} onClick={(e) => { if (e.target === e.currentTarget) setMoreOpen(false); }} aria-hidden={!moreOpen}>
        <div className="pro-more__sheet" role="dialog" aria-label={t('cab.more.title')}>
          <p className="pro-more__title">{t('cab.more.title')}</p>
          <div className="pro-more__grid">
            {[...side, ...extra, ['profile', 'user-round', t(ctx.profileLabel || 'acc.profile')]].map(([v, ic, label]) => (
              <button key={v} type="button" aria-current={view === v ? 'page' : undefined} onClick={() => { setMoreOpen(false); ctx.go(v); }}>
                <Icon name={ic} /><span>{label}</span>{counts[v] != null && counts[v] > 0 && <Badge n={counts[v]} muted={mutedCounts.includes(v)} />}
              </button>
            ))}
          </div>
          <Link to="/login" className="btn btn--line btn--sm btn--block" onClick={signOut}><Icon name="log-out" size="sm" /> {t('pro.nav.logout')}</Link>
        </div>
      </div>

      <OfferModal job={offerJob} />
      <RefuseModal job={refuseJob} />
      <CancelBookingModal offerId={ctx.modal?.proCancel || null} />
      <CloseDatesModal open={ctx.modal === 'close'} />
      <PayoutModal open={ctx.modal === 'payout'} />
      <PayoutMethodModal open={ctx.modal === 'bank'} />
      <ResolveModal offerId={ctx.modal?.resolve ?? null} />
      {extraModals}
    </DashContext.Provider>
  );
}
