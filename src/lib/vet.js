/* PetPals — vet clinics. No price list: the owner describes what is wrong, the clinic answers with an estimate
   (sure lines + "if needed" lines → a range) and a few times; the owner books one and chooses how to pay:
     online   — the top of the range is held on their card; after the visit the clinic's final bill is charged and the
                rest released (a bill above the hold needs the owner's OK for the difference). PetPals takes FEE of it.
     clinic   — paid at the clinic; the owner confirms the sum in the app, PetPals bills the clinic VISIT_FEE per visit.
   Clinics also sell monthly plans (an online contract: the owner's "Call the vet" button then calls that clinic) and
   partner pet insurance (the clinic gets INS_BONUS per policy).

   Shared store (every account in this browser reads it — no backend yet):
     'petpals:vet' → { cases: [Case], contracts: [Contract], policies: [Policy] }
   Case: { id, clinicId, clinic, ownerId, owner: { name, img, phone }, pet: { name, species, breed, img, age, health, vacc },
           text, photos: [url], urgency: 'today' | 'days' | 'none', createdAt,
           status: 'new' | 'est' | 'booked' | 'now' | 'closed' | 'declined' | 'cancelled',
           estimate?: { lines: [{ name, price, maybe }], slots: [iso], note, at },
           booking?: { slot, pay: 'online' | 'clinic', reserve, card, at },
           startedAt?, final?: { lines: [{ name, price }], total, note, next (days | null), at },
           settle?: { charged, refund, extra, fee, need (owner must confirm), confirmedAt },
           rating?, declineNote?, seen?: { owner: ts } }
   An open case (the owner asked every clinic nearby, not one): clinicId null, open: true, geo (owner's area, ~300 m),
           reach (km), answers: [{ clinicId, clinic, lines, slots, slotMode, note, at }], passed: [{ clinicId, note, at }].
           The owner picks an answer → it becomes a normal case of that clinic (clinicId, estimate, booking).
   estimate.slotMode: 'pick' — the times in slots (any day, even weeks ahead) · 'free3' — any free time of the clinic
           in its next 3 working days (read live from its hours when the owner books).
   A clinic's own settings: userKey(id, 'vet') → { plans, profile, insurance, quick } */
import { useEffect, useState } from 'react';
import { initialsAvatar, ls } from './utils.js';
import { publicOwner, readUsers, userById, userKey } from './users.js';
import { readAccount } from './account.js';
import { marketOf } from './markets.js';
import { distKm, fuzzGeo, profileGeo, routeUrl, withUnit } from './geo.js';
import { reviews } from './reviews.js';

const KEY = 'petpals:vet';
const readUsersSafe = () => { try { return readUsers(); } catch (_) { return []; } };
const EVT = 'petpals:vet';
export const FEE = () => marketOf().fee ?? 0.10; // PetPals' share of online payments and plans
/** Contracts (monthly plans owners sign with a clinic) are switched off for now (2026-12-09): no tab, no sale, no "my clinic".
    The data and screens stay — turn this on to bring them back. */
export const VET_PLANS = false;
/** what a clinic can mark in its profile («Что умеем»); its own words are kept as typed */
export const VET_SKILLS = ['xray', 'lab', 'ultra', 'surgery', 'dental', 'inpatient', 'vaccine', 'chip', 'ecg'];
export const VISIT_FEE = 4; // EUR per visit paid at the clinic
/** Partner pet insurance — switched OFF for now (2026-12-14, the user's call): no offer to owners, no section in the clinic
    profile, no bonus in Money, no demo policies. true brings it all back. */
export const VET_INSURANCE = false;
export const INS_BONUS = 6; // EUR to the clinic per insurance policy sold through its profile
export const INS_TIERS = [{ k: 'basic', price: 14, cover: 3000 }, { k: 'comfort', price: 24, cover: 6000 }, { k: 'max', price: 39, cover: 12000 }];
export const STATUSES = ['new', 'est', 'booked', 'now', 'closed'];
export const r2 = (n) => Math.round(n * 100) / 100;

/* ---------- clinic settings ---------- */
export const PLAN_ITEMS = ['vacc', 'check2', 'disc10', 'priority', 'chip', 'check6', 'parasites', 'chat', 'blood2', 'check3', 'disc15', 'meds'];
export const DEFAULT_PLANS = () => [
  { id: 'health', key: 'health', name: '', price: 19, on: true, top: true, items: ['vacc', 'check2', 'disc10', 'priority'] },
  { id: 'young', key: 'young', name: '', price: 29, on: true, items: ['chip', 'check6', 'parasites', 'chat'] },
  { id: 'senior', key: 'senior', name: '', price: 25, on: true, items: ['blood2', 'check3', 'disc15', 'meds'] },
];
/* Quick lines of an estimate / a bill (the clinic adds its own in "Clinic profile") */
export const DEFAULT_QUICK = () => [
  { key: 'exam', price: 55 }, { key: 'xray', price: 65, maybe: true }, { key: 'blood', price: 48, maybe: true }, { key: 'ultra', price: 70, maybe: true },
  { key: 'pain', price: 18 }, { key: 'vaccine', price: 35 }, { key: 'wound', price: 22 }, { key: 'bandage', price: 15 },
];
const DEFAULT_PROFILE = () => ({ lateFee: VET_DEFAULT_LATE_FEE, about: '', species: ['dog', 'cat', 'other'], phone: '', night: '', consult: true, urgent: true, team: [], photos: [], cover: '', logo: '', skills: [], amenities: [], langs: '' });
const DEFAULT_INS = () => ({ on: true, direct: true, afterVisit: true });

export function clinicOf(id) {
  const s = ls.get(userKey(id, 'vet'), null) || {};
  const acc = readAccount(id);
  const profile = { ...DEFAULT_PROFILE(), ...(s.profile || {}) };
  if (!profile.phone) profile.phone = acc.profile?.phone || '';
  return { plans: s.plans || DEFAULT_PLANS(), quick: s.quick || DEFAULT_QUICK(), insurance: VET_INSURANCE ? { ...DEFAULT_INS(), ...(s.insurance || {}) } : { ...DEFAULT_INS(), ...(s.insurance || {}), on: false, afterVisit: false, direct: false }, profile };
}
export function saveClinic(id, patch) {
  const cur = ls.get(userKey(id, 'vet'), null) || {};
  ls.set(userKey(id, 'vet'), { ...cur, ...patch });
  emit();
}
/** The clinic's name as owners see it */
export function clinicName(id) {
  const u = userById(id);
  const p = readAccount(id).profile || {};
  return (p.business || `${p.first || ''} ${p.last || ''}`.trim() || u?.email || '').trim();
}
export const planName = (t, p) => (p.name?.trim() || (p.key ? t('vet.plan.' + p.key) : ''));
export const itemName = (t, x) => (PLAN_ITEMS.includes(x) ? t('vet.pi.' + x) : x);
export const quickName = (t, q) => (q.name?.trim() || t('vet.q.' + q.key));

/* ---------- the shared store ---------- */
const empty = () => ({ cases: [], contracts: [], policies: [] });
export function readVet() {
  const v = ls.get(KEY, null);
  return v && Array.isArray(v.cases) ? { ...empty(), ...v } : empty();
}
function write(v) { ls.set(KEY, v); emit(); }
function emit() { try { window.dispatchEvent(new Event(EVT)); } catch (_) { /* no window */ } }
function edit(fn) { const v = readVet(); fn(v); write(v); return v; }
const patchCase = (id, fn) => edit((v) => { v.cases = v.cases.map((c) => (c.id === id ? { ...c, ...fn(c) } : c)); });
const newId = (p) => `${p}${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;

/** Re-render on every change of the store (this tab and other tabs) */
export function useVet() {
  const [v, setV] = useState(readVet);
  useEffect(() => {
    const on = () => setV(readVet());
    const onStorage = (e) => { if (!e.key || e.key === KEY || e.key.endsWith(':vet')) on(); };
    window.addEventListener(EVT, on);
    window.addEventListener('storage', onStorage);
    return () => { window.removeEventListener(EVT, on); window.removeEventListener('storage', onStorage); };
  }, []);
  return v;
}

/** sure part and top of an estimate */
export function rangeOf(lines = []) {
  const lo = lines.filter((l) => !l.maybe).reduce((s, l) => s + (Number(l.price) || 0), 0);
  const hi = lines.reduce((s, l) => s + (Number(l.price) || 0), 0);
  return { lo: r2(lo), hi: r2(hi) };
}
export const totalOf = (lines = []) => r2(lines.reduce((s, l) => s + (Number(l.price) || 0), 0));
/** Where the case is for the owner's tracker: 0 asked · 1 estimate · 2 booked / at the clinic · 3 bill */
export const stepOf = (c) => ({ new: 0, est: 1, booked: 2, now: 2, closed: 3 }[c.status] ?? 0);
/* ---------- open cases (asked to every clinic nearby) ---------- */
export const isOpen = (c) => !!c.open && !c.clinicId;
/** Where a clinic is on the map (its address in My profile) */
export const clinicGeo = (id) => profileGeo(readAccount(id).profile || {});
/** km from the clinic to the owner's area (null: one of them isn't on the map) */
export function distOf(c, clinicId) {
  const g = clinicGeo(clinicId);
  return g && c.geo ? distKm(g, c.geo) : null;
}
/** An open case reaches this clinic: within the owner's radius, not answered "no", not taken by another clinic */
export function reaches(c, clinicId) {
  if (!isOpen(c) || !['new', 'est'].includes(c.status)) return false;
  if ((c.passed || []).some((x) => x.clinicId === clinicId)) return false;
  const km = distOf(c, clinicId);
  return km == null ? false : km <= (c.reach || 25);
}
/** The case as one clinic sees it on its board: its own answer is "the estimate", unanswered = new */
export function viewForClinic(c, clinicId) {
  if (!isOpen(c)) return c;
  const a = (c.answers || []).find((x) => x.clinicId === clinicId);
  return { ...c, status: a ? 'est' : 'new', estimate: a || undefined, km: distOf(c, clinicId) };
}

/** Where the patient lives, as this clinic may see it (the same rule as the other cabinets): the town and about how far
    from the clinic while it is only a request; the exact address (street, flat) and a route once the owner has booked here. */
export function patientPlace(c, clinicId) {
  const p = withUnit(c.ownerId ? readAccount(c.ownerId).profile || {} : {});
  const exact = c.clinicId === clinicId && ['booked', 'now', 'closed'].includes(c.status);
  const geo = exact ? profileGeo(p) || c.geo || null : fuzzGeo(c.geo || profileGeo(p));
  const cg = clinicGeo(clinicId);
  const km = geo && cg ? Math.round(distKm(cg, geo) * 10) / 10 : null;
  const city = String(p.city || '').trim();
  const addr = exact ? [p.addr, p.unit].map((x) => String(x || '').trim()).filter(Boolean).join(', ') : '';
  if (!city && km == null && !addr) return null;
  return { city, km, exact, addr, route: exact && (addr || geo) ? routeUrl([addr, p.zip, city].filter(Boolean).join(' '), profileGeo(p)) : null };
}

/** The owner still has to do something on this case */
export const ownerTodo = (c) => c.status === 'est' || (c.status === 'closed' && (c.settle?.need && !c.settle?.confirmedAt));

/* ---------- owner actions ---------- */
export function ask({ clinicId, ownerId, pet, text, photos = [], urgency = 'days' }) {
  const o = publicOwner(ownerId) || { name: '', img: '' };
  const c = {
    id: newId('vc'), clinicId, clinic: clinicName(clinicId), ownerId, owner: { ...o, phone: readAccount(ownerId).profile?.phone || '' },
    pet, text: text.trim(), photos, urgency, createdAt: Date.now(), status: 'new',
  };
  edit((v) => { v.cases.unshift(c); });
  return c;
}
/** The clinic books a visit itself (a phone call, someone at the desk): already booked, paid at the clinic.
    ownerId: the client's account when the clinic found them among its clients, else 'manual:<phone digits>' (no account) */
export function bookManual({ clinicId, ownerId = null, owner, phone, address = '', pet, text = '', slot }) {
  const digits = String(phone || '').replace(/\D/g, '').slice(-9);
  const [a = '', ...rest] = String(owner || '').trim().split(/\s+/);
  const c = {
    id: newId('vc'), clinicId, clinic: clinicName(clinicId), ownerId: ownerId || 'manual:' + digits, manual: true,
    owner: { name: String(owner || '').trim(), img: initialsAvatar(a, rest.join(' ')), phone: String(phone || '').trim(), ...(String(address || '').trim() ? { address: String(address).trim() } : {}) },
    pet: { ...pet, img: pet.img || initialsAvatar(pet.name, '') },
    text: String(text || '').trim(), photos: [], urgency: 'none', createdAt: Date.now(), status: 'booked',
    estimate: { lines: [], slots: [slot], slotMode: 'pick', note: '', at: Date.now() },
    booking: { slot, pay: 'clinic', reserve: 0, at: Date.now() },
  };
  edit((v) => { v.cases.unshift(c); });
  return c;
}
/** The clinic corrects a client's details on every case of this clinic (the history keeps one name / phone / address).
    A client with a PetPals account owns their name — only phone / address the account does not give are changed here. */
export function editClient(clinicId, ownerId, { name, phone, address }) {
  edit((v) => { v.cases = v.cases.map((c) => {
    if (c.clinicId !== clinicId || c.ownerId !== ownerId) return c;
    const o = { ...c.owner };
    if (name != null) { const n = String(name).trim(); const [a = '', ...rest] = n.split(/\s+/); o.name = n; if (c.manual) o.img = initialsAvatar(a, rest.join(' ')); }
    if (phone != null) o.phone = String(phone).trim();
    if (address != null) { const ad = String(address).trim(); if (ad) o.address = ad; else delete o.address; }
    return { ...c, owner: o };
  }); });
}
/** The clinic corrects a pet (name, species, breed, age) on every case of this clinic with it */
export function editPet(clinicId, ownerId, oldName, patch) {
  edit((v) => { v.cases = v.cases.map((c) => {
    if (c.clinicId !== clinicId || c.ownerId !== ownerId || c.pet?.name !== oldName) return c;
    const pet = { ...c.pet, ...patch };
    if (c.manual && patch.name && patch.name !== oldName && String(c.pet.img || '').startsWith('data:image/svg')) pet.img = initialsAvatar(patch.name, '');
    return { ...c, pet };
  }); });
}
/** Ask every clinic within reach km (the request form): the clinics answer with estimates, the owner picks one */
export function askNearby({ ownerId, pet, text, photos = [], urgency = 'days', geo, reach = 25 }) {
  const o = publicOwner(ownerId) || { name: '', img: '' };
  const c = {
    id: newId('vc'), clinicId: null, clinic: '', open: true, geo, reach, answers: [], passed: [],
    ownerId, owner: { ...o, phone: readAccount(ownerId).profile?.phone || '' },
    pet, text: text.trim(), photos, urgency, createdAt: Date.now(), status: 'new',
  };
  edit((v) => { v.cases.unshift(c); });
  return c;
}
/** Clinics an open request reaches right now (for the form's counter) */
export function clinicsNear(geo, reach) {
  if (!geo) return [];
  const vets = readUsersSafe().filter((u) => u.role === 'vet' && ls.get(userKey(u.id, 'services'), null)?.services?.vetVisit?.on);
  return vets.map((u) => ({ id: u.id, km: (() => { const g = clinicGeo(u.id); return g ? distKm(g, geo) : null; })() })).filter((x) => x.km != null && x.km <= reach);
}
/** The owner takes one clinic's answer: the case becomes that clinic's, booked at the time and way chosen */
export function chooseAnswer(id, clinicId, { slot, pay, card }) {
  patchCase(id, (c) => {
    const a = (c.answers || []).find((x) => x.clinicId === clinicId);
    if (!a) return {};
    return {
      open: false, clinicId, clinic: a.clinic, estimate: { lines: a.lines, slots: a.slots, slotMode: a.slotMode, note: a.note, at: a.at },
      status: 'booked', booking: { slot, pay, card: pay === 'online' ? card || null : null, reserve: pay === 'online' ? rangeOf(a.lines).hi : 0, lateFee: clinicLateFee(clinicId), at: Date.now() },
    };
  });
}
export function book(id, { slot, pay, card }) {
  patchCase(id, (c) => ({ status: 'booked', booking: { slot, pay, card: pay === 'online' ? card || null : null, reserve: pay === 'online' ? rangeOf(c.estimate?.lines).hi : 0, lateFee: clinicLateFee(c.clinicId), at: Date.now() } }));
}
/** A follow-up the clinic recommended when closing a visit (final.next): the owner picks a free time and is booked at once —
    paid at the clinic, the price after the visit. Linked both ways (new case followUp.of → the visit, the visit's followUpId →
    the new case), so the clinic sees it is its own recommendation and the owner sees "booked" instead of the button. */
export function bookFollowUp(prevId, { slot, note = '' }) {
  let made = null;
  edit((v) => {
    const p = v.cases.find((x) => x.id === prevId);
    if (!p || p.status !== 'closed') return;
    const now = Date.now();
    made = {
      id: newId('vc'), clinicId: p.clinicId, clinic: p.clinic, ownerId: p.ownerId, owner: p.owner, pet: p.pet, text: note.trim(), photos: [], urgency: 'none', createdAt: now, status: 'booked',
      followUp: { of: p.id, at: p.final?.at || null, next: p.final?.next || null, note: p.final?.note || '', text: p.text || '' },
      estimate: { lines: [], slots: [slot], slotMode: 'pick', note: '', at: now },
      booking: { slot, pay: 'clinic', card: null, reserve: 0, at: now },
    };
    v.cases.unshift(made);
    p.followUpId = made.id;
  });
  return made;
}
/** The follow-up booked for this closed visit, unless it was cancelled */
export const followUpOf = (c, v = readVet()) => (c ? v.cases.find((x) => x.followUp?.of === c.id && !['cancelled', 'declined'].includes(x.status)) || null : null);
/* ---------- cancellations, no-shows, the bill nobody confirmed ----------
   A fee is only taken from a card hold (pay 'online'); a visit paid at the clinic has nothing to take it from —
   a late cancel / no-show is then only kept on record (lateCount) for the clinic to see. */
export const VET_FREE_CANCEL_H = 24; // the owner cancels free until this many hours before the visit
/* Finnish consumer law (kuluttajansuojalaki) sets no sum: the fee must be told before booking, be reasonable —
   compensation for the time kept, not a penalty, never more than the visit itself — and a sudden illness or accident of
   the owner lets them cancel without it. Finnish clinics use ONE fee for a late cancel and a no-show alike; each clinic
   sets its own in «Профиль клиники» (profile.lateFee), the sum shown when booking is kept on the booking (booking.lateFee). */
export const VET_DEFAULT_LATE_FEE = 25;
export const VET_MAX_LATE_FEE = 100;
/** The clinic's fee for a late cancel / no-show now (0…VET_MAX_LATE_FEE) */
export const clinicLateFee = (clinicId) => Math.max(0, Math.min(VET_MAX_LATE_FEE, Number(clinicOf(clinicId).profile.lateFee ?? VET_DEFAULT_LATE_FEE) || 0));
/** The fee this booking was made with (the terms the owner saw) — at most the card hold and the sure part of the estimate */
function feeOf(c) {
  const hold = c.booking?.pay === 'online' ? c.booking.reserve || 0 : 0;
  const sure = rangeOf(c.estimate?.lines || []).lo || hold;
  return r2(Math.min(c.booking?.lateFee ?? clinicLateFee(c.clinicId), hold, sure || hold));
}
export const noShowFee = (c) => feeOf(c);
export const VET_NOSHOW_AFTER_MIN = 30; // the clinic can mark a no-show this long after the start time
export const BILL_CONFIRM_H = 48; // a bill the owner did not answer is confirmed by itself after this
/** a case of a client with no PetPals account (the clinic booked them by phone / at the desk) */
export const noAccount = (c) => String(c?.ownerId || '').startsWith('manual:');
const slotTs = (c) => new Date(c.booking?.slot || 0).getTime();
/** a booked visit can be started on its own day only (like the trainer's sessions): not days ahead by mistake */
export const canStartVisit = (c, now = new Date()) => c?.status === 'booked' && new Date(slotTs(c)).toDateString() === now.toDateString();
/** What cancelling this booking now costs the owner */
/** force: the owner fell suddenly ill / had an accident — no fee (the law's "compelling reason") */
export function cancelTerms(c, now = Date.now(), force = false) {
  const online = c.booking?.pay === 'online';
  const hold = online ? c.booking.reserve || 0 : 0;
  const late = slotTs(c) - now < VET_FREE_CANCEL_H * 36e5;
  const fee = late && !force ? feeOf(c) : 0;
  return { late, online, hold, fee, refund: r2(hold - fee), freeUntil: slotTs(c) - VET_FREE_CANCEL_H * 36e5 };
}
/** by 'owner': the terms above · by 'clinic': the owner gets the whole hold back */
export function cancelCase(id, by = 'owner', { force = false } = {}) {
  patchCase(id, (c) => {
    const booked = c.status === 'booked';
    const terms = booked && by === 'owner' ? cancelTerms(c, Date.now(), force) : null;
    const hold = c.booking?.pay === 'online' ? c.booking.reserve || 0 : 0;
    const money = !booked ? {} : terms ? { cancelFee: terms.fee, refund: terms.refund, late: terms.late && !force, ...(force && terms.late ? { forceReason: true } : {}) } : { cancelFee: 0, refund: hold };
    return { status: 'cancelled', cancelledBy: by, cancelledAt: Date.now(), ...money };
  });
}
export const canMarkNoShow = (c, now = Date.now()) => c.status === 'booked' && now > slotTs(c) + VET_NOSHOW_AFTER_MIN * 60e3;
/** The clinic marks that the owner did not come */
export function markNoShow(id) {
  patchCase(id, (c) => {
    if (!canMarkNoShow(c)) return {};
    const hold = c.booking?.pay === 'online' ? c.booking.reserve || 0 : 0;
    const fee = feeOf(c);
    return { status: 'cancelled', cancelledBy: 'clinic', noShow: true, cancelledAt: Date.now(), cancelFee: fee, refund: r2(hold - fee) };
  });
}
/** How often this owner cancelled late or did not come (the clinic sees it on the card) */
export const lateCount = (ownerId, v = readVet()) => v.cases.filter((c) => c.ownerId === ownerId && (c.noShow || c.late)).length;
/** When a waiting bill confirms itself */
export const billAutoAt = (c) => (c.final?.at || 0) + BILL_CONFIRM_H * 36e5;
/** Backend job stand-in (run with the other timers): bills the owner left unanswered past BILL_CONFIRM_H are confirmed.
    Paid at the clinic: the sum is taken as paid. Online above the hold: only the hold is charged — the difference
    needs the owner's yes, so the clinic asks for it itself (extraDue). */
export function vetDue(now = Date.now()) {
  const v = readVet();
  if (!v.cases.some((c) => c.status === 'closed' && c.settle?.need && !c.settle.confirmedAt && billAutoAt(c) <= now)) return;
  edit((x) => {
    x.cases = x.cases.map((c) => (c.status === 'closed' && c.settle?.need && !c.settle.confirmedAt && billAutoAt(c) <= now
      ? { ...c, settle: c.booking?.pay === 'online'
        ? { ...c.settle, extraDue: c.settle.extra, extra: 0, confirmedAt: now, auto: true }
        : { ...c.settle, confirmedAt: now, auto: true } }
      : c));
  });
}
/** The owner OKs the bill: the sum paid at the clinic, or the part above the online hold */
export function confirmBill(id) {
  patchCase(id, (c) => ({ settle: { ...c.settle, charged: c.booking?.pay === 'online' ? c.final.total : c.settle.charged, extra: 0, confirmedAt: Date.now() } }));
}
/** The owner's stars for a visit: kept on the case and, like every other booking, as a review of the clinic in the shared
    reviews (lib/reviews.js), so its rating on the home page, its profile and its «Отзывы» page include it.
    One review per visit (rating again replaces it). */
export function rateCase(id, rating) {
  patchCase(id, () => ({ rating }));
  const c = readVet().cases.find((x) => x.id === id);
  if (!c?.clinicId) return;
  reviews.add(
    { id: 'vet-' + c.id, reqId: null, pro: { id: c.clinicId, role: 'vet', name: c.clinic || clinicName(c.clinicId) }, pet: c.pet?.name || '', svc: 'vetVisit' },
    { id: c.ownerId, name: c.owner?.name || '', img: c.owner?.img || '' },
    { rating, aspects: { punctual: rating, care: rating, comm: rating }, tags: [], text: '', recommend: rating >= 4 },
  );
}
export function seeCase(id) { patchCase(id, (c) => ({ seen: { ...(c.seen || {}), owner: Date.now() } })); }

/* ---------- clinic actions ---------- */
/* the clinic answers: on its own case the estimate; on an open case one answer among the others (by clinicId) */
export function sendEstimate(id, { lines, slots, slotMode = 'pick', note }, clinicId = null) {
  const est = { lines: lines.map((l) => ({ name: l.name, price: r2(Number(l.price) || 0), maybe: !!l.maybe })), slots: slotMode === 'free3' ? [] : slots, slotMode, note: note.trim(), at: Date.now() };
  patchCase(id, (c) => {
    if (!isOpen(c)) return { status: 'est', estimate: est };
    const answers = (c.answers || []).filter((a) => a.clinicId !== clinicId).concat({ ...est, clinicId, clinic: clinicName(clinicId) });
    return { status: 'est', answers, seen: { ...(c.seen || {}), owner: 0 } };
  });
}
export function declineCase(id, note, clinicId = null) {
  patchCase(id, (c) => (isOpen(c)
    ? (() => { const answers = (c.answers || []).filter((x) => x.clinicId !== clinicId); return { passed: [...(c.passed || []).filter((x) => x.clinicId !== clinicId), { clinicId, note: note.trim(), at: Date.now() }], answers, status: answers.length ? 'est' : 'new' }; })()
    : { status: 'declined', declineNote: note.trim(), declinedAt: Date.now() }));
}
export function startVisit(id) { patchCase(id, () => ({ status: 'now', startedAt: Date.now() })); }
export function closeVisit(id, { lines, note, next }) {
  patchCase(id, (c) => {
    const total = totalOf(lines);
    const online = c.booking?.pay === 'online';
    const reserve = c.booking?.reserve || 0;
    const settle = online
      ? { charged: Math.min(total, reserve), refund: r2(Math.max(0, reserve - total)), extra: r2(Math.max(0, total - reserve)), fee: r2(total * FEE()), need: total > reserve }
      // a client without an account (booked / walked in by the clinic) has no app to confirm in: settled at once
      : noAccount(c) ? { charged: total, refund: 0, extra: 0, fee: VISIT_FEE, need: false, confirmedAt: Date.now() }
      : { charged: total, refund: 0, extra: 0, fee: VISIT_FEE, need: true };
    return { status: 'closed', final: { lines: lines.map((l) => ({ name: l.name, price: r2(Number(l.price) || 0) })), total, note: note.trim(), next, at: Date.now() }, settle };
  });
}

/* ---------- contracts & insurance ---------- */
export function signContract({ clinicId, ownerId, pet, plan }) {
  const o = publicOwner(ownerId) || { name: '', img: '' };
  const k = { id: newId('vk'), clinicId, ownerId, owner: o, pet, planId: plan.id, plan: { key: plan.key || null, name: plan.name || '', price: plan.price }, since: Date.now(), status: 'active', paid: true };
  edit((v) => { v.contracts.unshift(k); });
  return k;
}
export function cancelContract(id) { edit((v) => { v.contracts = v.contracts.map((k) => (k.id === id ? { ...k, status: 'cancelled', cancelledAt: Date.now() } : k)); }); }
export function buyPolicy({ clinicId, ownerId, pet, tier }) {
  const o = publicOwner(ownerId) || { name: '', img: '' };
  const tr = INS_TIERS.find((x) => x.k === tier);
  edit((v) => { v.policies.unshift({ id: newId('vp'), clinicId, ownerId, owner: o, pet, tier, price: tr?.price || 0, at: Date.now() }); });
}
/** "My clinic": the one I have a running contract with (latest) — its phones for the "Call the vet" button */
export function myClinic(ownerId, v = readVet()) {
  if (!VET_PLANS) return null;
  const k = v.contracts.find((x) => x.ownerId === ownerId && x.status === 'active');
  if (!k) return null;
  const c = clinicOf(k.clinicId);
  return { id: k.clinicId, name: clinicName(k.clinicId), phone: c.profile.phone, night: c.profile.night, contract: k };
}
export const insuredPet = (ownerId, petName, v = readVet()) => VET_INSURANCE && v.policies.some((p) => p.ownerId === ownerId && p.pet?.name === petName);

/* The demo clinics' cases, plans and policies are made with the rest of the demo world (lib/demoWorld.js) */
