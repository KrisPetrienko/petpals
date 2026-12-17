/* PetPals — the demo world: everything that happened between the demo accounts, made once when the demo is built
   (lib/users.js resetDemo). Every booking is a real owner request + the provider's offer the owner accepted + its
   payment in the shared stores — exactly what the cabinets create when people use them — so each cabinet shows it
   the normal way: owners in their dashboard, sitters in Today / Calendar / Care, salons in their calendar,
   trainers in their schedule, vet clinics on their board.

   What is made, dated from today:
     · the coming week of every provider (walks, home visits, boarding stays, grooming, training sessions, vet visits),
       some of it already running (a stay that started two days ago, a week of daily walks);
     · finished jobs of the last two months: paid (fee to PetPals, the rest paid out to the provider) and reviewed
       by the owner, sometimes answered; yesterday's jobs wait for the owner's confirmation;
     · chats about every booking; offers the owner turned down; offers waiting on open requests; a direct job offer;
     · vet clinics: cases in every column of the board, monthly plans signed by owners, insurance policies.
   Nobody without an account appears anywhere.

   Kept free of imports from users.js / vet.js (import cycles): the users and helpers come in as arguments. */
import { ls, unsplash, ymd } from './utils.js';
import { readAccount, writeAccount } from './account.js';
import { isIban } from './iban.js';
import { readPayout } from './payout.js';
import { marketOf } from './markets.js';
import { initialPrices } from '../pages/groomer/data.js';
import { DEFAULT_HOURS, TRAINER_DEFAULT_HOURS, scheduleProblem } from '../pages/groomer/hours.js';
import { initialPrograms } from '../pages/trainer/data.js';
import { TXT_RU, askRu, clinicGenericRu, demoIsRu } from './demoRu.js';

const r2 = (n) => Math.round(n * 100) / 100;
const FEE = () => marketOf().fee;
const VISIT_FEE = 4; // lib/vet.js
const INS = { basic: 14, comfort: 24, max: 39 }; // lib/vet.js INS_TIERS
const VET_INSURANCE = false; // lib/vet.js — insurance switched off for now
const PLAN_PRICE = { health: 19, young: 29, senior: 25 }; // lib/vet.js DEFAULT_PLANS

/* ---------- time ---------- */
const NOW = () => Date.now();
const T0 = () => { const d = new Date(); d.setHours(0, 0, 0, 0); return d; };
const dayAt = (n, hhmm = '00:00') => { const d = T0(); d.setDate(d.getDate() + n); const [h, m] = hhmm.split(':').map(Number); d.setHours(h, m, 0, 0); return d; };
const hm = (d) => `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
const plus = (d, min) => new Date(d.getTime() + min * 60e3);
const span = (s, e) => `${hm(s)}–${hm(e)}`;

/* ---------- a repeatable "random" ---------- */
function rng(seed) {
  let a = seed >>> 0;
  return () => { a = (a + 0x6d2b79f5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
const km = (a, b) => {
  if (!a || !b) return 999;
  const R = 6371, rad = (x) => (x * Math.PI) / 180;
  const dLat = rad(b.lat - a.lat), dLng = rad(b.lng - a.lng);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(h));
};

/* ---------- what people write ---------- */
const TXT = {
  offer: {
    walking: ['Hi! I walk in your area every day and would love to take {pet} out 🐾', 'Hello! Happy to walk {pet} — harness or collar, whatever you prefer.', 'Hi, I can do these walks. I send a photo and the route after each one.'],
    sitting: ['Hi! I can visit {pet} at these times — food, water, litter and some play.', 'Hello! I have experience with shy pets and can give medication.', 'Hi, happy to take care of {pet} while you are away, photo after every visit.'],
    boarding: ['Hi! {pet} is welcome at my place — fenced yard and a quiet room.', 'Hello! I have room for {pet} on these dates, daily photo reports.', 'Hi, we would love to host {pet}. Bring the food and a favourite toy.'],
    grooming: ['Hi! We can do that for {pet}. Shampoo for sensitive skin included.', 'Hello! One pet at a time in our salon, no cages. See you!', 'Hi, booked {pet} in — please come 5 minutes early.'],
    training: ['Hi! Let’s start with a short assessment and a plan for {pet}.', 'Hello! I work with reward-based methods only. Bring treats and the usual leash.', 'Hi, happy to help {pet} — we will practise in a quiet place first.'],
  },
  accept: ['Great, booked! 🙏', 'Thank you, see you then!', 'Perfect, thanks!', 'Booked — {pet} will be happy 😊', 'Thanks! Door details are in my profile.'],
  after: {
    walking: ['Walk done! {pet} was a very good dog today 🐕', 'Back home — 4.2 km, lots of sniffing. Water bowl filled.', '{pet} met a friend in the park, all good!'],
    sitting: ['Visit done: food, fresh water, litter cleaned. {pet} came out to play 🐱', 'All good here! {pet} ate everything.', 'Done — medication given with the food as agreed.'],
    boarding: ['{pet} settled in nicely and is sleeping on the sofa 😄', 'Morning walk done, breakfast eaten. Photo attached!', '{pet} is having a great time with us.'],
    grooming: ['{pet} is ready for pick-up — fluffy and clean ✨', 'All done! Nails trimmed, ears cleaned.', 'Finished — {pet} was very patient today.'],
    training: ['Great session! Homework: 3 × 5 minutes of “wait” at the door.', '{pet} did really well with loose-leash walking today.', 'Good progress — keep the treats small and practise recall daily.'],
  },
  review: {
    walking: ['Always on time and {pet} comes home happy and tired.', 'Reliable walker, photos after every walk. Recommended!', 'Great with {pet}, even on rainy days.', 'Good walks, a bit late once but let us know.'],
    sitting: ['Took great care of {pet}, followed the checklist exactly.', 'Calm and patient with our shy {pet}. Photo after every visit!', 'Gave the medication without any trouble. Thank you!', 'Nice visits, would have liked a bit longer play time.'],
    boarding: ['{pet} had a holiday of his own — will book again!', 'Daily photos were so reassuring. Thank you!', 'Lovely home, {pet} did not want to leave 😄', 'Good care, pick-up time was a bit tight.'],
    grooming: ['{pet} looks amazing and was calm the whole time.', 'Best cut so far, very gentle with nails.', 'Friendly salon, fair price, before/after photos too.', 'Nice result, a little more off the ears next time.'],
    training: ['We see progress already after two sessions!', 'Clear instructions and homework that works.', 'Very patient with {pet}, recommended for reactive dogs.', 'Good trainer, sessions sometimes ran a bit long.'],
  },
  reply: ['Thank you! It was a pleasure 🐾', 'Thanks for the kind words — see you next time!', 'Thank you, {pet} is a star!'],
  ownerRev: ['Clear instructions and everything ready. A pleasure!', 'Friendly owner, paid on time. Recommended.', 'Great communication, {pet} is lovely.'],
  // a trainer's last lesson with a dog: [topic, report, homework] — one is picked per dog so the cabinet doesn't repeat itself
  lessons: [
    ['Leash walking', 'Good focus, less pulling at the start.', '3 × 5 min loose-leash practice daily.'],
    ['Recall', 'Comes back at once in a quiet place, still slow near other dogs.', 'Recall in the garden 5 times a day, a big treat every time.'],
    ['Wait at the door', 'Waited 10 seconds with the door open — great progress.', '“Wait” at the door before every walk.'],
    ['Settle on the mat', 'Lies down on the mat, but gets up after a minute.', 'Mat while you eat: start with 2 min, add a minute each day.'],
  ],
};
const fill = (s, v) => String(s).replace(/\{(\w+)\}/g, (_, k) => (v[k] != null ? v[k] : ''));

/* ---------- vet ---------- */
const VET_TEXT = {
  dog: [['Limping on the back left leg since last night, doesn’t let me touch it. Eats normally.', [['exam', 55], ['xray', 65, true], ['pain', 18, true]]],
    ['Scratches the ears and shakes the head since Sunday.', [['exam', 55], ['Ear cytology', 35, true]]],
    ['Yearly vaccination and a check-up.', [['vaccine', 35], ['exam', 55]]],
    ['Vomited twice this morning, a bit tired.', [['exam', 55], ['blood', 48, true], ['ultra', 70, true]]],
    ['Red itchy patches on the belly.', [['exam', 55], ['Skin scraping', 25, true]]],
    ['Cut a paw on glass during the walk, bleeding a little.', [['exam', 55], ['wound', 22], ['bandage', 15, true]]]],
  cat: [['Drinks a lot more than usual lately.', [['exam', 55], ['blood', 48], ['Urine test', 30, true]]],
    ['Yearly vaccination.', [['vaccine', 35], ['exam', 55]]],
    ['Sneezes a lot since Friday, eats less.', [['exam', 55], ['pain', 18, true]]],
    ['Dental check — bad breath.', [['exam', 55], ['Dental cleaning', 120, true]]]],
  other: [['Not eating his pellets, only hay.', [['exam', 55], ['Teeth check', 25, true]]], ['Yearly check-up.', [['exam', 55]]]],
};
const QUICK_NAME = { exam: 'Examination', xray: 'X-ray', blood: 'Blood test', ultra: 'Ultrasound', pain: 'Painkiller', vaccine: 'Vaccination', wound: 'Wound care', bandage: 'Bandage' };
const vetLines = (list) => list.map(([k, price, maybe]) => ({ name: QUICK_NAME[k] || k, price, maybe: !!maybe }));
const VET_NOTE = ['Mild sprain. Rest for 7 days, short leash walks only, painkiller with food for 3 days.', 'Ear infection — drops twice a day for 10 days, check-up after that.',
  'Vaccinated, healthy. Next booster in a year.', 'Mild gastritis. Light diet for 3 days, plenty of water.', 'Allergic dermatitis — hypoallergenic food and the cream twice a day.', 'Wound cleaned and bandaged. Change the bandage in 2 days.'];
const CLINIC = {
  'greenpaw@petpals.test': { about: 'Family clinic for dogs, cats and small pets in Tikkurila. X-ray and lab on site — blood test results the same day.', night: '+358 40 765 4321',
    team: [['Dr. Aino Laine', 'Surgery, orthopaedics · 12 years', 'photo-1559839734-2b71ea197ec2'], ['Dr. Mikko Virta', 'Internal medicine, cats · 8 years', 'photo-1612349317150-e413f6a5b16d']] },
};
const CLINIC_GENERIC = (city) => ({ about: `Small animal clinic in ${city}: vaccinations, check-ups, surgery and dental care. Lab results the same day.`, night: '' });
const VET_PHOTOS = ['photo-1628009368231-7bb7cfcb0def', 'photo-1576201836106-db1758fd1c97', 'photo-1583337130417-3346a1be7dee'];

/** Build the world (deps: the users list and helpers from lib/users.js) */
export function buildDemoWorld({ users, userKey, proName }) {
  // the interface is Russian: the chats are written in Russian (stored texts are swapped after, lib/demoRu.js)
  const RU = demoIsRu();
  const W = RU ? TXT_RU : TXT;
  const rand = rng(20261207);
  const pick = (list) => list[Math.floor(rand() * list.length)];
  const chance = (p) => rand() < p;
  const now = NOW();
  const fee = FEE();

  /* ---------- people ---------- */
  const sizeOf = (p) => (p.species !== 'dog' ? 'S' : p.weight >= 40 ? 'XL' : p.weight >= 25 ? 'L' : p.weight >= 10 ? 'M' : 'S');
  const owners = users.filter((u) => u.role === 'owner').map((u) => {
    const a = readAccount(u.id), p = a.profile || {};
    const cards = ls.get(userKey(u.id, 'cards'), []) || [];
    const card = cards.find((c) => c.def) || cards[0];
    return {
      id: u.id, email: u.email, name: `${p.first} ${(p.last || '').charAt(0)}.`, full: `${p.first} ${p.last}`, img: a.avatar || '', phone: p.phone, geo: p.geo,
      addr: `${p.addr}, ${p.zip} ${p.city}`, card: card ? `${card.type} •• ${card.last4}` : 'Visa •• 0000', last4: card?.last4 || '0000',
      pets: (ls.get(userKey(u.id, 'pets'), []) || []).map((pt) => ({ ...pt, img: pt.photos?.[0] || '', size: sizeOf(pt), key: `${u.id}:${pt.name}` })),
    };
  });
  const ownerBy = (email) => owners.find((o) => o.email === email);
  const petOf = (o, name) => o?.pets.find((p) => p.name === name);
  const pros = users.filter((u) => u.role !== 'owner').map((u) => {
    const a = readAccount(u.id), p = a.profile || {};
    const st = ['sitter', 'vet'].includes(u.role) ? ls.get(userKey(u.id, 'services'), null) : null;
    const isVet = u.role === 'vet';
    const name = proName(u);
    return {
      id: u.id, role: u.role, email: u.email, geo: p.geo, city: p.city, name, img: a.avatar || '', st, isVet,
      // the same defaults as in the cabinets: an account that never saved its price list / courses / hours still has them
      prices: u.role === 'groomer' ? ls.get(userKey(u.id, 'prices'), null) || initialPrices() : null,
      programs: u.role === 'trainer' ? ls.get(userKey(u.id, 'programs'), null) || initialPrograms() : null,
      hours: ['sitter', 'vet'].includes(u.role) ? null : { ...(u.role === 'groomer' ? DEFAULT_HOURS : TRAINER_DEFAULT_HOURS), ...(ls.get(userKey(u.id, 'hours'), null) || {}) },
      who: { id: u.id, role: u.role, name, img: a.avatar || '', rating: null },
    };
  });
  const proBy = (email) => pros.find((p) => p.email === email);

  /* ---------- what each provider does and charges ---------- */
  const on = (p, svc) => !!p.st?.services?.[svc]?.on;
  const takes = (p, pet, svc) => {
    if (p.role === 'groomer') return ['dog', 'cat'].includes(pet.species);
    if (p.role === 'trainer') return pet.species === 'dog';
    if (p.isVet) return true;
    if (!on(p, svc)) return false;
    if (svc === 'walking' && pet.species !== 'dog') return false;
    const pets = p.st?.pets;
    return !Array.isArray(pets) || !pets.length || pets.includes(pet.species) || (pet.species === 'rabbit' && pets.includes('other'));
  };
  const sitPrice = (p, svc, min) => {
    const s = p.st.services[svc];
    if (svc === 'boarding') return Number(s.price) || 40;
    if (s.unit === 'hr') return r2((Number(s.price) || 15) * Math.max(0.5, min / 60));
    if (min >= 60 && s.p60) return Number(s.p60);
    return Number(s.price) || 15;
  };
  const groomPlan = (p, pet) => {
    const list = pet.species === 'cat' ? ['bath', 'nails'] : pick([['fullGroom', 'nails'], ['fullGroom'], ['bath', 'nails', 'ears'], ['haircut', 'nails'], ['deshed', 'bath']]);
    const ok = list.filter((k) => p.prices?.[k]?.on !== false && p.prices?.[k]);
    const svcs = ok.length ? ok : ['bath'];
    const price = svcs.reduce((s, k) => s + (Number(p.prices?.[k]?.price?.[pet.size]) || 30), 0);
    const min = Math.max(30, svcs.reduce((s, k) => s + (Number(p.prices?.[k]?.min) || 30), 0));
    return { svcs, price, min: Math.ceil(min / 30) * 30 };
  };
  const lesson = (p) => {
    const priv = Object.values(p.programs || {}).filter((v) => v.on && v.kind === 'private');
    const first = priv[0] || { min: 60 };
    const best = priv.slice().sort((a, b) => a.price / a.sessions - b.price / b.sessions)[0];
    return { min: first.min || 60, price: best ? Math.round(best.price / best.sessions) : 40 };
  };

  /* ---------- who is busy when ---------- */
  const busy = {}; // key (pet key / provider id) → [[start, end]]
  const isFree = (k, s, e) => !(busy[k] || []).some(([a, b]) => s < b && e > a);
  const take = (k, s, e) => { (busy[k] = busy[k] || []).push([+s, +e]); };
  const boarders = {}; // provider id → [[start, end]] (up to 2 guests at a time)
  const boardFree = (id, s, e) => (boarders[id] || []).filter(([a, b]) => s < b && e > a).length < 2;
  // a pet has one walker / sitter / trainer at a time (an owner doesn't book two walkers for the same week)
  const regular = {}; // `${petKey}|${svc}` → provider id

  /* ---------- the stores ---------- */
  const mk = { offers: [], threads: {}, read: {}, checklists: {}, payments: {}, dms: {}, reviews: [], ownerReviews: [], visitLog: {} };
  const reqs = {}; // owner id → their requests (added to the ones they already have)
  owners.forEach((o) => { reqs[o.id] = ls.get(userKey(o.id, 'requests'), []) || []; });
  let reqSeq = 81000, offSeq = 0, revSeq = 0;
  const newOfferId = () => `od${(++offSeq).toString(36).padStart(4, '0')}`;
  // people write in the daytime (08–22) and never in the future
  const human = (ts) => { const d = new Date(ts); const h = d.getHours(); if (h < 8) d.setHours(8 + (d.getMinutes() % 3), d.getMinutes()); else if (h >= 22) d.setHours(21, d.getMinutes()); return Math.min(d.getTime(), now - (5 + (d.getMinutes() % 40)) * 60e3); };
  const msgAt = (who, text, ts0, img) => { const ts = human(ts0); const d = new Date(ts); return { who, text, day: ymd(d), time: hm(d), ts, ...(img ? { img } : {}) }; };
  const payouts = {}; // provider id → payout id of the week

  /* One booking: the owner's request, the provider's offer the owner accepted, its payment, chat, checklist,
     the log of walks / visits done, a review. slots: [{ start, end }] (several = a series of walks / visits). */
  function book({ pro, owner, pet, svc, slots, price, where, extra = {}, review = true, unreadPro = false, competitors = true, invite = false }) {
    const first = slots[0], last = slots[slots.length - 1];
    const start = first.start, end = last.end;
    const reqId = ++reqSeq;
    const from = ymd(start), to = ymd(svc === 'boarding' ? end : last.start);
    const time = svc === 'boarding' ? span(start, end) : [...new Set(slots.map((s) => span(s.start, s.end)))].join(', ');
    const total = r2(price);
    const per = svc === 'boarding' ? Math.max(1, Math.round((T0Of(end) - T0Of(start)) / 864e5)) : slots.length;
    const budgetKind = { walking: 'walk', sitting: 'day', boarding: 'night' }[svc] || 'price';
    const budget = budgetKind === 'price' ? null : Math.round(total / per);
    const postedAt = human(Math.min(start.getTime() - (2 + rand() * 6) * 864e5, now - (1 + rand() * 20) * 3600e3));
    const acceptedAt = Math.min(now - 2 * 60e3, Math.max(postedAt + 30 * 60e3, human(postedAt + (2 + rand() * 20) * 3600e3)));
    const r = {
      id: reqId, market: 'FI', svc, pet: pet.name, from, to, time, where, budget, budgetKind,
      notes: extra.notes ?? (pet.care || ''), addr: owner.addr, geo: owner.geo, precision: 'house', status: 'searching', offers: 0, shared: true, postedAt,
      ...(svc === 'walking' ? { walks: [...new Set(slots.map((s) => span(s.start, s.end)))].map((x) => ({ t1: x.slice(0, 5), t2: x.slice(6) })) } : {}),
      ...(extra.req || {}), ...(invite ? { private: true } : {}),
    };
    reqs[owner.id].push(r);
    const id = invite ? `id${(++offSeq).toString(36).padStart(4, '0')}` : newOfferId();
    const o = {
      id, jobId: 'own-' + reqId, reqId, demo: false, market: 'FI', ownerId: owner.id, owner: owner.name, ownerImg: owner.img,
      pet: pet.name, petImg: pet.img, species: pet.species, svc, from, to, time, where: where === 'home' ? 'owner' : 'sitter',
      budget: { amount: budget, kind: budgetKind }, pro: pro.who, price: total, amount: total, cur: 'EUR', status: 'accepted', ts: acceptedAt,
      ...(extra.offer || {}), ...(invite ? { invite: true, method: owner.card, notes: r.notes } : {}),
    };
    mk.offers.push(o);
    const v = { pet: pet.name };
    const thread = invite
      ? [msgAt('owner', RU ? askRu(pet.name, pet.care) : `Hi! Could you take ${pet.name} on these dates? ${pet.care || ''}`.trim(), postedAt + 6e5), msgAt('pro', fill(pick(W.accept), v), acceptedAt)]
      : [msgAt('pro', fill(pick(W.offer[svc]), v), postedAt + (1 + rand() * 5) * 3600e3), msgAt('owner', fill(pick(W.accept), v), acceptedAt)];
    // the payment and how far the job got
    const doneAt = end.getTime() + (10 + rand() * 30) * 60e3;
    const recent = doneAt > now - 40 * 3600e3;
    const state = end.getTime() > now ? 'held' : recent && chance(0.45) ? 'done' : 'captured';
    const pay = {
      id, offerId: id, reqId, market: 'FI', cur: 'EUR', svc, pet: pet.name, owner: owner.name, ownerId: owner.id,
      pro: { id: pro.id, role: pro.role, name: pro.name }, amount: total, method: owner.card, from, to, time, status: 'held', heldAt: acceptedAt,
    };
    if (state !== 'held') Object.assign(pay, { status: 'done', doneAt });
    if (state === 'captured') {
      const capturedAt = Math.min(now - 60e3, doneAt + (1 + rand() * 20) * 3600e3);
      Object.assign(pay, { status: 'captured', charged: total, fee: r2(total * fee), net: r2(total - total * fee), capturedAt });
      if (capturedAt < now - 5 * 864e5) {
        const wk = Math.floor(capturedAt / (7 * 864e5));
        payouts[pro.id] = payouts[pro.id] || {};
        payouts[pro.id][wk] = payouts[pro.id][wk] || `po${pro.id.slice(-4)}${wk}`;
        Object.assign(pay, { paidOutAt: capturedAt + 3 * 864e5, payoutId: payouts[pro.id][wk] });
      }
    }
    mk.payments[id] = pay;
    // walks / visits already done: started and finished (the owner sees the times, the schedule shows them done)
    const log = {};
    slots.forEach((s, i) => {
      if (s.end.getTime() > now) return;
      log[i + 1] = { startedAt: s.start.getTime() + Math.round(rand() * 4) * 60e3, endedAt: s.end.getTime() + Math.round(rand() * 6 - 3) * 60e3 };
      if (svc !== 'boarding' && i === slots.length - 1 && (svc === 'walking' || svc === 'sitting')) thread.push(msgAt('pro', fill(pick(W.after[svc]), v), s.end.getTime() + 5 * 60e3, pet.img));
    });
    if (Object.keys(log).length && ['walking', 'sitting'].includes(svc)) mk.visitLog[id] = log;
    if (['grooming', 'training'].includes(svc) && state !== 'held') thread.push(msgAt('pro', fill(pick(W.after[svc]), v), doneAt));
    if (svc === 'boarding' && start.getTime() < now) thread.push(msgAt('pro', fill(pick(W.after.boarding), v), Math.min(now - 2 * 3600e3, start.getTime() + 20 * 3600e3), pet.img));
    mk.threads[id] = thread.sort((a, b) => a.ts - b.ts);
    mk.read[`owner:${id}`] = thread.length;
    mk.read[`pro:${id}`] = unreadPro ? thread.length - 1 : thread.length;
    // the owner's daily checklist for a home visit / boarding stay, ticked on the days that passed
    if (svc === 'sitting' || svc === 'boarding') {
      const items = checklistOf(pet, svc);
      const done = {};
      for (let d = new Date(T0Of(start)); d.getTime() <= Math.min(now, end.getTime()); d.setDate(d.getDate() + 1)) {
        if (d.getTime() + 864e5 > now && ymd(d) === ymd(new Date(now))) {
          done[ymd(d)] = Object.fromEntries(items.filter((it) => it.time && it.time < hm(new Date(now))).map((it) => [it.id, it.time]));
        } else done[ymd(d)] = Object.fromEntries(items.map((it) => [it.id, it.time || '12:00']));
      }
      const arrivesToday = svc === 'boarding' && ymd(start) === ymd(new Date(now));
      mk.checklists[reqId] = { items, done: arrivesToday ? {} : done };
      if (svc === 'boarding' && start.getTime() < now && !arrivesToday) {
        const sk = userKey(pro.id, 'stays');
        const cur = ls.get(sk, null) || { out: [], photos: {} };
        ls.set(sk, { ...cur, in: { ...(cur.in || {}), [id]: start.getTime() } });
      }
    }
    // the owner's review and the provider's review of the owner
    if (state === 'captured' && review && chance(0.78)) {
      const rating = chance(0.72) ? 5 : chance(0.85) ? 4 : 3;
      const txt = pick(W.review[svc]);
      // 5★ = any text; 4★ = any but the most positive one; 3★ = the critical one (before, every 3–4★ review had the same text)
      const text = fill(rating === 5 ? txt : rating === 4 ? pick(W.review[svc].slice(1)) : W.review[svc][3], v);
      const ts = pay.capturedAt + 2 * 3600e3;
      const rv = {
        id: `rvw${(++revSeq).toString(36)}`, offerId: id, reqId, pro: { id: pro.id, role: pro.role, name: pro.name }, ownerId: owner.id, owner: owner.name, ownerImg: owner.img,
        pet: pet.name, svc, rating, aspects: { punctual: rating, care: Math.min(5, rating + (chance(0.5) ? 0 : 0)), comm: rating }, tags: rating === 5 ? ['punctual', 'happy', 'again'].filter(() => chance(0.7)) : [],
        text, recommend: rating >= 4, date: ymd(new Date(ts)), ts,
      };
      if (chance(0.35)) Object.assign(rv, { reply: fill(pick(W.reply), v), replyTs: ts + 5 * 3600e3 });
      mk.reviews.push(rv);
    }
    if (state === 'captured' && chance(0.6)) {
      mk.ownerReviews.push({ id: `orv${(++revSeq).toString(36)}`, offerId: id, ownerId: owner.id, owner: owner.name, pro: { id: pro.id, role: pro.role, name: pro.name, img: pro.img },
        svc, pet: pet.name, rating: chance(0.85) ? 5 : 4, text: fill(pick(W.ownerRev), v), date: ymd(new Date(pay.capturedAt + 864e5)), ts: pay.capturedAt + 864e5 });
    }
    // other providers who answered the same request — the owner chose this one
    if (competitors && !invite && chance(0.35)) {
      const rival = pros.filter((p) => p.id !== pro.id && p.role === pro.role && !p.isVet && takes(p, pet, svc) && km(p.geo, owner.geo) < 25)
        .sort((a, b) => km(a.geo, owner.geo) - km(b.geo, owner.geo))[Math.floor(rand() * 2)];
      if (rival) {
        const rid = newOfferId();
        const rp = r2(total * (1 + (rand() * 0.3 - 0.05)));
        mk.offers.push({ ...o, id: rid, pro: rival.who, price: rp, amount: rp, status: 'declined', chosenOther: true, ts: postedAt + 3 * 3600e3 });
        mk.threads[rid] = [msgAt('pro', fill(pick(W.offer[svc]), v), postedAt + 3 * 3600e3)];
        mk.read[`pro:${rid}`] = 1; mk.read[`owner:${rid}`] = 1;
      }
    }
    slots.forEach((s) => take(pet.key, s.start, s.end));
    if (svc === 'boarding') { (boarders[pro.id] = boarders[pro.id] || []).push([+start, +end]); take(pet.key, start, end); } else slots.forEach((s) => take(pro.id, s.start, s.end));
    return o;
  }
  const T0Of = (d) => { const x = new Date(d); x.setHours(0, 0, 0, 0); return x.getTime(); };
  let ckSeq = 0;
  function checklistOf(pet, svc) {
    const ck = (text, time) => ({ id: `ck${(++ckSeq).toString(36)}`, text, time });
    const feeds = pet.feedTimes >= 3 ? ['08:00', '13:00', '19:00'] : ['08:00', '19:00'];
    const items = feeds.map((t) => ck(pet.species === 'cat' ? 'Food and fresh water' : 'Food', t));
    if (pet.health && /tablet|pill|Vetmedin|Prednisolone|supplement|drops/i.test(pet.health)) items.push(ck('Medication — see notes', pet.health.match(/(\d{1,2}:\d{2})/)?.[1]?.padStart(5, '0') || '09:00'));
    if (pet.species === 'cat') items.push(ck('Clean the litter box', ''));
    if (pet.species === 'dog' && svc === 'boarding') { items.push(ck('Morning walk', '07:30')); items.push(ck('Evening walk', '20:00')); }
    if (pet.species === 'other') items.push(ck('20 min floor time', '17:00'));
    items.push(ck('Photo to the owner', ''));
    return items;
  }

  /* ---------- slot makers (inside working hours, free for both the pet and the provider) ---------- */
  const worksAt = (pro, s, e) => !pro.hours || !scheduleProblem(pro.hours, [], s, e); // salons and trainers have a weekly schedule
  // a story's day, or the nearest one when it falls on a day off (the demo is built on any weekday); never moves past ↔ future
  const near = (n) => (n < 0 ? [n, n - 1, n - 2] : n === 0 ? [0, 1, 2] : [n, n + 1, n - 1, n + 2].filter((x) => x > 0));
  const series = (pet, pro, days, times, min) => {
    const out = [];
    days.forEach((n) => times.forEach((t) => { const s = dayAt(n, t), e = plus(s, min); out.push({ start: s, end: e }); }));
    return out.every((s) => worksAt(pro, s.start, s.end) && isFree(pet.key, s.start, s.end) && isFree(pro.id, s.start, s.end)) ? out : null;
  };
  const oneSlot = (pet, pro, days, times, min) => {
    for (const n of days) for (const t of times) {
      const s = dayAt(n, t), e = plus(s, min);
      if (worksAt(pro, s, e) && isFree(pet.key, s, e) && isFree(pro.id, s, e) && (n !== 0 || s.getTime() > now + 3600e3 || e.getTime() < now)) return [{ start: s, end: e }];
    }
    return null;
  };
  const stay = (pet, pro, d1, d2) => {
    const s = dayAt(d1, '10:00'), e = dayAt(d2, '17:00');
    return isFree(pet.key, s, e) && boardFree(pro.id, +s, +e) ? [{ start: s, end: e }] : null;
  };
  const shuffle = (list) => list.map((x) => [rand(), x]).sort((a, b) => a[0] - b[0]).map((x) => x[1]);
  const nearPets = (pro, svc, maxKm = 30) => owners
    .map((o) => ({ o, d: km(pro.geo, o.geo) })).filter((x) => x.d <= maxKm).sort((a, b) => a.d - b.d)
    .flatMap(({ o }) => o.pets.filter((pt) => takes(pro, pt, svc)).map((pt) => ({ owner: o, pet: pt })));

  /* ---------- 1. the main demo accounts: stories to try out ---------- */
  const A = ownerBy('anna.kim@petpals.test'), E = ownerBy('emily@petpals.test');
  const sara = ownerBy('sara.o13@petpals.test'), david = ownerBy('david.o14@petpals.test'), mike = ownerBy('mike.o15@petpals.test');
  const olivia = ownerBy('olivia.o16@petpals.test'), tom = ownerBy('tom.o17@petpals.test'), lisa = ownerBy('lisa.o18@petpals.test');
  const katja = proBy('katja@petpals.test'), jake = proBy('jake@petpals.test'), sofia = proBy('sofia@petpals.test'), mark = proBy('mark@petpals.test');
  const mia = proBy('mia@petpals.test'), lena = proBy('lena@petpals.test'), green = proBy('greenpaw@petpals.test');
  const walks = (pro, owner, pet, days, t, min = 60, o = {}) => {
    const sl = series(pet, pro, days, [t], min);
    if (!sl) return null;
    regular[`${pet.key}|walking`] = pro.id;
    return book({ pro, owner, pet, svc: 'walking', slots: sl, price: sitPrice(pro, 'walking', min) * sl.length, where: 'home', ...o });
  };
  const visits = (pro, owner, pet, days, times, min = 30, o = {}) => {
    const sl = series(pet, pro, days, times, min);
    if (!sl) return null;
    regular[`${pet.key}|sitting`] = pro.id;
    return book({ pro, owner, pet, svc: 'sitting', slots: sl, price: sitPrice(pro, 'sitting', min) * sl.length, where: 'home', ...o });
  };
  const board = (pro, owner, pet, d1, d2, o = {}) => {
    const sl = stay(pet, pro, d1, d2);
    if (!sl) return null;
    return book({ pro, owner, pet, svc: 'boarding', slots: sl, price: sitPrice(pro, 'boarding') * Math.max(1, d2 - d1), where: 'sitter', ...o });
  };
  const groom = (pro, owner, pet, days, times, o = {}) => {
    const g = groomPlan(pro, pet);
    const sl = oneSlot(pet, pro, days, times, g.min);
    if (!sl) return null;
    return book({ pro, owner, pet, svc: 'grooming', slots: sl, price: g.price, where: 'sitter',
      extra: { notes: o.notes || 'Please be gentle with the paws.', req: { services: g.svcs, size: pet.size, flags: [] }, offer: { services: g.svcs, size: pet.size, flags: [] } }, ...o });
  };
  const train = (pro, owner, pet, days, times, o = {}) => {
    const l = lesson(pro);
    const sl = oneSlot(pet, pro, days, times, l.min);
    if (!sl) return null;
    regular[`${pet.key}|training`] = pro.id;
    return book({ pro, owner, pet, svc: 'training', slots: sl, price: l.price, where: o.where || 'sitter', extra: { notes: o.notes || 'Pulls on the leash, gets excited around other dogs.' }, ...o });
  };

  if (A && katja && jake && sofia && mia && lena) {
    const bruno = petOf(A, 'Bruno'), mochi = petOf(A, 'Mochi');
    walks(jake, A, bruno, [-2, -1, 0, 1, 2, 3, 4], '07:30', 60);                       // a week of morning walks, running now
    visits(katja, A, mochi, [2, 3, 4], ['18:00'], 30, { extra: { notes: 'Mochi is shy — give her a few minutes. ¼ Vetmedin in the wet food at 18:00. Door code 4521#.' } });
    groom(mia, A, bruno, near(3), ['11:00', '13:00']);
    [-20, -13, 1, 5].forEach((n) => train(lena, A, bruno, near(n), ['17:00']));
    board(sofia, A, mochi, -24, -21);                                                    // last month: paid and reviewed
    walks(katja, A, bruno, [-1], '17:30', 60, { review: false });                         // yesterday: may wait for Anna's OK
    walks(jake, A, bruno, [-30, -29, -28], '07:30', 60);
  }
  if (E && katja && jake && mia) {
    const luna = petOf(E, 'Luna');
    board(katja, E, luna, -1, 2, { unreadPro: true });                                    // staying with Katja right now
    groom(mia, E, luna, near(-16), ['10:00']);
    walks(jake, E, luna, [-12, -11, -10], '17:00', 60);
    // a direct job offer to Jake, waiting for his answer
    const sl = series(luna, jake, [4, 5, 6], ['17:00'], 60);
    if (sl) {
      const o = book({ pro: jake, owner: E, pet: luna, svc: 'walking', slots: sl, price: sitPrice(jake, 'walking', 60) * 3, where: 'home', invite: true, review: false });
      o.status = 'invited'; o.expiresAt = now + 20 * 3600e3; o.ts = now - 2 * 3600e3;
      delete mk.payments[o.id]; delete mk.visitLog[o.id];
      mk.threads[o.id] = [msgAt('owner', 'Hi Jake! Could you walk Luna three evenings next week? Harness is by the door 🙏', now - 2 * 3600e3)];
      mk.read[`owner:${o.id}`] = 1; mk.read[`pro:${o.id}`] = 0;
    }
  }
  if (sara && sofia) board(sofia, sara, petOf(sara, 'Pepper'), 3, 6, { extra: { notes: 'Pepper snores a little 😄 I will bring his bed and food. 200 g dry food morning and evening, no chicken.' } });
  if (david && mark) visits(mark, david, petOf(david, 'Simba'), [0, 1, 2, 3], ['08:00', '20:00'], 30, { extra: { notes: 'Simba hides on day one — that is normal. Half a pill of Prednisolone at 20:00 in wet food.' } });
  if (mike && katja && lena) { walks(katja, mike, petOf(mike, 'Rocky'), [1, 3], '08:00', 60); train(lena, mike, petOf(mike, 'Rocky'), [0, 2], ['18:00', '19:00']); }
  if (olivia && mia && mark) { groom(mia, olivia, petOf(olivia, 'Bella'), near(1), ['14:00']); visits(mark, olivia, petOf(olivia, 'Milo'), [5, 6], ['09:00'], 30); }
  if (lisa && mia && lena) { groom(mia, lisa, petOf(lisa, 'Coco'), near(2), ['10:00']); train(lena, lisa, petOf(lisa, 'Coco'), [-6, -7, 3], ['16:00']); }
  if (tom && jake) walks(jake, tom, petOf(tom, 'Max'), [0, 1, 2, 3, 4], '12:00', 60);

  /* ---------- 2. everyone else: the coming week + the last two months, with owners close by ---------- */
  const countFuture = (pro) => mk.offers.filter((o) => o.pro.id === pro.id && o.status === 'accepted' && mk.payments[o.id]?.status === 'held').length;
  const countPast = (pro) => mk.offers.filter((o) => o.pro.id === pro.id && o.status === 'accepted' && mk.payments[o.id] && mk.payments[o.id].status !== 'held').length;
  const DAYS = [0, 1, 2, 3, 4, 5, 6];
  const ownerFuture = (o) => mk.offers.filter((x) => x.ownerId === o.id && x.status === 'accepted' && mk.payments[x.id]?.status === 'held').length;
  const ownerPast = (o) => mk.offers.filter((x) => x.ownerId === o.id && x.status === 'accepted' && mk.payments[x.id] && mk.payments[x.id].status !== 'held').length;
  const PAST = [-3, -5, -8, -11, -15, -19, -24, -29, -35, -42, -50, -57];
  // providers with the fewest pets around go first (otherwise their nearest pets are already busy with someone else)
  const svcOf = (p) => (p.role === 'groomer' ? 'grooming' : p.role === 'trainer' ? 'training' : ['walking', 'sitting', 'boarding'].find((x) => on(p, x)));
  const scarce = (p) => nearPets(p, svcOf(p), 25).length;
  pros.filter((p) => !p.isVet).sort((a, b) => scarce(a) - scarce(b)).forEach((pro) => {
    const svcs = pro.role === 'groomer' ? ['grooming'] : pro.role === 'trainer' ? ['training'] : ['walking', 'sitting', 'boarding'].filter((s) => on(pro, s));
    const futureGoal = pro.role === 'groomer' ? 7 : pro.role === 'trainer' ? 4 : 3;
    const pastGoal = pro.role === 'sitter' ? 4 : 6;
    for (const when of ['future', 'past']) {
      let guard = 0;
      while ((when === 'future' ? countFuture(pro) < futureGoal : countPast(pro) < pastGoal) && guard++ < 40) {
        const svc = svcs[guard % svcs.length];
        const cands = shuffle(nearPets(pro, svc, pro.role === 'sitter' && svc !== 'boarding' ? 25 : 40).slice(0, 30));
        let made = null;
        for (const { owner, pet } of cands) {
          // nobody gets more than a normal week: up to 5 bookings ahead per owner (the main demo owners: their stories only + 1)
          if (when === 'future' && ownerFuture(owner) >= (['anna.kim@petpals.test', 'emily@petpals.test'].includes(owner.email) ? 0 : 5)) continue;
          if (when === 'past' && ownerPast(owner) >= 10) continue;
          const reg = regular[`${pet.key}|${svc}`];
          // a pet keeps its regular walker / sitter / trainer for the week; a one-off walk by someone else is fine
          if (when === 'future' && reg && reg !== pro.id && ['sitting', 'training'].includes(svc)) continue;
          const days = when === 'future' ? shuffle(DAYS) : shuffle(PAST).slice(0, 4);
          if (svc === 'walking') {
            const t = pick(['08:00', '12:00', '16:30', '18:00']);
            // in the coming week: often a few days in a row; in the past: single walks
            const run = when === 'future' && chance(0.5) && !regular[`${pet.key}|walking`] ? [days[0], days[0] + 1, days[0] + 2].filter((n) => n <= 6) : [days[0]];
            made = walks(pro, owner, pet, run, t, run.length > 1 ? 60 : pick([30, 60]));
          } else if (svc === 'sitting') {
            const d0 = days[0];
            made = visits(pro, owner, pet, when === 'future' ? [d0, d0 + 1].filter((n) => n <= 6) : [d0, d0 + 1, d0 + 2], [pick(['09:00', '18:00'])], pick([30, 60]));
          } else if (svc === 'boarding') {
            const d0 = when === 'future' ? pick([-2, 0, 1, 3, 4]) : days[0];
            made = board(pro, owner, pet, d0, d0 + 2 + Math.floor(rand() * 3));
          } else if (svc === 'grooming') {
            made = groom(pro, owner, pet, days, shuffle(['09:00', '10:30', '12:00', '13:30', '15:00', '16:30']));
          } else if (svc === 'training') {
            const where = pick(['home', 'sitter']);
            made = train(pro, owner, pet, days, shuffle(['09:00', '11:00', '16:00', '17:00', '18:00', '19:00']), { where });
            // a course: the same dog comes again a few days later
            if (made && when === 'future') { const d = Math.round((new Date(made.from + 'T00:00') - T0()) / 864e5); train(pro, owner, pet, [d + 3, d + 2, d + 4].filter((n) => n <= 6), [made.time.slice(0, 5), '18:00', '17:00'], { where }); }
          }
          if (made) break;
        }
        if (!made && guard > 30) break;
      }
    }
  });

  /* ---------- 3. open requests: offers waiting for the owner's choice ---------- */
  owners.forEach((owner) => {
    reqs[owner.id].filter((r) => r.status === 'searching' && !mk.offers.some((o) => o.reqId === r.id)).forEach((r) => {
      const pet = petOf(owner, r.pet);
      if (!pet) return;
      const fit = pros.filter((p) => !p.isVet && (r.svc === 'grooming' ? p.role === 'groomer' : r.svc === 'training' ? p.role === 'trainer' : p.role === 'sitter') && takes(p, pet, r.svc))
        .sort((a, b) => km(a.geo, owner.geo) - km(b.geo, owner.geo)).slice(0, 3);
      fit.slice(0, 1 + Math.floor(rand() * 2)).forEach((pro, k) => {
        const id = newOfferId();
        const nights = Math.max(1, Math.round((new Date(r.to) - new Date(r.from)) / 864e5));
        const price = r.svc === 'grooming' ? groomPlan(pro, pet).price : r.svc === 'training' ? lesson(pro).price
          : r.svc === 'boarding' ? sitPrice(pro, 'boarding') * nights : sitPrice(pro, r.svc, 60) * (nights + 1);
        const ts = now - (3 + k * 5 + rand() * 10) * 3600e3;
        const o = {
          id, jobId: 'own-' + r.id, reqId: r.id, demo: false, market: 'FI', ownerId: owner.id, owner: owner.name, ownerImg: owner.img, pet: pet.name, petImg: pet.img,
          species: pet.species, svc: r.svc, from: r.from, to: r.to, time: r.time, where: r.where === 'home' ? 'owner' : 'sitter', budget: { amount: r.budget ?? null, kind: r.budgetKind },
          pro: pro.who, price: r2(price), amount: r2(price), cur: 'EUR', status: 'pending', ts, ...(r.services ? { services: r.services, size: r.size, flags: r.flags || [] } : {}),
        };
        const m = msgAt('pro', fill(pick(W.offer[r.svc] || W.offer.sitting), { pet: pet.name }), ts);
        // salons answer with free times to tap
        if (r.svc === 'grooming') {
          const day = new Date(r.from + 'T00:00');
          o.slots = ['10:00', '13:00', '15:30'].map((t) => { const s = new Date(day); const [h, mi] = t.split(':').map(Number); s.setHours(h, mi, 0, 0); return { start: s.toISOString(), end: plus(s, 90).toISOString() }; });
          m.slots = o.slots;
        }
        mk.offers.push(o);
        mk.threads[id] = [m];
        mk.read[`pro:${id}`] = 1; mk.read[`owner:${id}`] = 0;
      });
    });
  });
  // Anna Kim: boarding for Mochi in two weeks — three sitters answered, she still has to choose
  if (A) {
    const mochi = petOf(A, 'Mochi');
    const reqId = ++reqSeq;
    const r = { id: reqId, market: 'FI', svc: 'boarding', pet: 'Mochi', from: ymd(dayAt(12)), to: ymd(dayAt(15)), time: '10:00–17:00', where: 'sitter', budget: 40, budgetKind: 'night',
      notes: 'Weekend trip. Mochi needs ¼ Vetmedin at 9:00 with food and a quiet room.', addr: A.addr, geo: A.geo, precision: 'house', status: 'searching', offers: 0, shared: true, postedAt: now - 30 * 3600e3 };
    reqs[A.id].push(r);
    mk.checklists[reqId] = { items: checklistOf(mochi, 'boarding'), done: {} };
    [[sofia, 40, 'Hello! I have 6 years with shy cats and can give Vetmedin — I worked at a vet clinic. Quiet room ready.'],
      [katja, 38, 'Hi Anna! Mochi already knows me from the home visits — happy to host her 🐱'],
      [proBy('linnea.board3@petpals.test'), 35, 'Hi! Cat hotel at home with a separate quiet room. Daily photos.']].filter(([p]) => p).forEach(([pro, night, text], k) => {
      const id = newOfferId();
      const ts = now - (26 - k * 6) * 3600e3;
      mk.offers.push({ id, jobId: 'own-' + reqId, reqId, demo: false, market: 'FI', ownerId: A.id, owner: A.name, ownerImg: A.img, pet: 'Mochi', petImg: mochi.img, species: 'cat', svc: 'boarding',
        from: r.from, to: r.to, time: r.time, where: 'sitter', budget: { amount: 40, kind: 'night' }, pro: pro.who, price: night * 3, amount: night * 3, cur: 'EUR', status: 'pending', ts });
      mk.threads[id] = [msgAt('pro', text, ts)];
      mk.read[`pro:${id}`] = 1; mk.read[`owner:${id}`] = k === 2 ? 1 : 0;
    });
  }

  /* ---------- 4. vet clinics: cases on every board, plans, insurance ---------- */
  const vet = { cases: [], contracts: [], policies: [] };
  let vSeq = 0;
  const vetOwner = (o) => ({ name: o.name, img: o.img, phone: o.phone || '' });
  const vetPet = (p) => ({ name: p.name, species: p.species, breed: p.breed || '', img: p.img, age: p.birth ? String(new Date().getFullYear() - Number(p.birth.slice(0, 4))) : '', health: p.health || '', vacc: p.vacc || '' });
  const vetSlot = (pro, pet, days, times) => {
    for (const n of days) {
      const dow = dayAt(n).getDay();
      const hours = dow === 0 ? ['10:00', '16:00'] : dow === 6 ? ['09:00', '17:00'] : ['08:00', '20:00'];
      for (const t of times) {
        if (t < hours[0] || t >= hours[1]) continue;
        const s = dayAt(n, t), e = plus(s, 30);
        if (s.getTime() > now + 1800e3 && isFree(pet.key, s, e) && isFree(pro.id, s, e)) { take(pro.id, s, e); take(pet.key, s, e); return s; }
      }
    }
    return null;
  };
  const vetCase = (pro, owner, pet, status, o = {}) => {
    const sp = VET_TEXT[pet.species] ? pet.species : pet.species === 'bird' ? 'other' : 'other';
    const [text, lines0] = o.story || pick(VET_TEXT[sp]);
    const lines = vetLines(lines0);
    const created = o.created ?? now - (1 + rand() * 30) * 3600e3;
    const c = { id: `vcw${(++vSeq).toString(36)}`, clinicId: pro.id, clinic: pro.name.split(' · ').pop(), ownerId: owner.id, owner: vetOwner(owner), pet: vetPet(pet),
      text, photos: o.photos || [], urgency: o.urgency || pick(['days', 'days', 'none', 'today']), createdAt: created, status };
    if (status === 'new') return c;
    const estAt = created + (0.3 + rand()) * 3600e3;
    const slots = o.slots || [vetSlot(pro, pet, [1, 2], ['10:00', '11:30', '14:00']), vetSlot(pro, pet, [2, 3], ['09:30', '13:00', '16:00'])].filter(Boolean).map((d) => d.toISOString());
    c.estimate = { lines, slots, note: o.note || '', at: estAt };
    if (status === 'est') return c;
    const pay = o.pay || pick(['online', 'online', 'clinic']);
    const hi = lines.reduce((s, l) => s + l.price, 0);
    c.booking = { slot: o.slot.toISOString(), pay, reserve: pay === 'online' ? hi : 0, ...(pay === 'online' ? { card: owner.last4 } : {}), at: estAt + 2 * 3600e3 };
    if (status === 'booked') return c;
    if (status === 'now') { c.startedAt = o.startedAt; return c; }
    // closed: the bill (the "if needed" lines done half the time), how it was settled
    const final = lines.filter((l) => !l.maybe || chance(0.5)).map(({ name, price }) => ({ name, price }));
    const total = final.reduce((s, l) => s + l.price, 0);
    const at = o.slot.getTime() + 40 * 60e3;
    const online = pay === 'online';
    const confirmed = o.confirmed ?? true;
    c.final = { lines: final, total, note: pick(VET_NOTE), next: chance(0.3) ? pick([7, 10, 30]) : null, at };
    c.settle = online
      ? { charged: Math.min(total, c.booking.reserve), refund: r2(Math.max(0, c.booking.reserve - total)), extra: 0, fee: r2(total * fee), need: false }
      : { charged: total, refund: 0, extra: 0, fee: VISIT_FEE, need: true, confirmedAt: confirmed ? at + 3 * 3600e3 : null };
    if (chance(0.6)) c.rating = chance(0.75) ? 5 : 4;
    return c;
  };
  const closedAt = (pro, pet, daysAgo) => {
    const s = dayAt(-daysAgo, pick(['09:00', '10:30', '13:00', '15:30']));
    take(pro.id, s, plus(s, 30)); take(pet.key, s, plus(s, 30));
    return s;
  };
  pros.filter((p) => p.isVet).forEach((pro) => {
    const near = nearPets(pro, 'vetVisit', 30).length >= 10 ? nearPets(pro, 'vetVisit', 30) : nearPets(pro, 'vetVisit', 60);
    const isGreen = pro.email === 'greenpaw@petpals.test';
    // the clinic's profile (owners see it) and its board
    const prof = CLINIC[pro.email] || (RU ? { ...CLINIC_GENERIC(pro.city), about: clinicGenericRu(pro.city) } : CLINIC_GENERIC(pro.city));
    ls.set(userKey(pro.id, 'vet'), {
      profile: { about: prof.about, species: ['dog', 'cat', 'other'], phone: readAccount(pro.id).profile?.phone || '', night: prof.night || '', consult: true, urgent: true,
        team: (prof.team || [[readAccount(pro.id).profile?.first ? `Dr. ${readAccount(pro.id).profile.first} ${readAccount(pro.id).profile.last}` : 'Dr.', 'General practice · 10 years', 'photo-1559839734-2b71ea197ec2']])
          .map(([name, role, img]) => ({ name, role, img: unsplash(img, 160) })),
        photos: VET_PHOTOS.map((x) => unsplash(x, 600)) },
    });
    const cases = [];
    if (isGreen) {
      const g = (email, petName) => { const o = ownerBy(email); return o && petOf(o, petName) ? [o, petOf(o, petName)] : null; };
      const add = (who, status, o) => { if (who) cases.push(vetCase(pro, who[0], who[1], status, o)); };
      add(g('mike.o15@petpals.test', 'Rocky'), 'new', { story: VET_TEXT.dog[0], urgency: 'today', created: now - 12 * 60e3, photos: [unsplash('photo-1537151625747-768eb6cf92b2', 400)] });
      add(g('emily@petpals.test', 'Luna'), 'est', { story: VET_TEXT.dog[1], urgency: 'days', created: now - 130 * 60e3 });
      const pep = g('sara.o13@petpals.test', 'Pepper');
      if (pep) { const s = vetSlot(pro, pep[1], [0, 1], ['17:00', '17:30', '18:00']); if (s) add(pep, 'booked', { story: VET_TEXT.dog[4], slot: s, pay: 'online', slots: [s.toISOString()] }); }
      const mo = g('anna.kim@petpals.test', 'Mochi');
      if (mo) { const s = vetSlot(pro, mo[1], [1, 2], ['10:30', '11:00']); if (s) add(mo, 'booked', { story: VET_TEXT.cat[1], slot: s, pay: 'online', slots: [s.toISOString()], urgency: 'none' }); }
      const max = g('tom.o17@petpals.test', 'Max');
      const open = new Date().getHours() >= 8 && new Date().getHours() < 19 && new Date().getDay() !== 0;
      if (max && open) {
        const s = new Date(now - 15 * 60e3); s.setMinutes(Math.floor(s.getMinutes() / 30) * 30, 0, 0);
        take(pro.id, s, plus(s, 30)); take(max[1].key, s, plus(s, 30));
        add(max, 'now', { story: VET_TEXT.dog[5], urgency: 'today', slot: s, startedAt: now - 14 * 60e3, pay: 'online', created: now - 90 * 60e3, slots: [s.toISOString()] });
      } else if (max) { const s = vetSlot(pro, max[1], [1], ['09:00', '09:30']); if (s) add(max, 'booked', { story: VET_TEXT.dog[5], slot: s, pay: 'online', slots: [s.toISOString()] }); }
      const milo = g('olivia.o16@petpals.test', 'Milo');
      if (milo) { const s = vetSlot(pro, milo[1], [2, 3], ['12:00', '14:30']); if (s) add(milo, 'booked', { story: VET_TEXT.cat[0], slot: s, pay: 'clinic', slots: [s.toISOString()] }); }
      const coco = g('lisa.o18@petpals.test', 'Coco');
      if (coco) { const s = vetSlot(pro, coco[1], [4, 5], ['10:00', '15:00']); if (s) add(coco, 'booked', { story: VET_TEXT.dog[2], slot: s, pay: 'clinic', slots: [s.toISOString()], urgency: 'none' }); }
      [['anna.kim@petpals.test', 'Bruno', 30], ['david.o14@petpals.test', 'Simba', 2], ['mikko.o5@petpals.test', 'Lumi', 5], ['emilia.o6@petpals.test', 'Nala', 8],
        ['sara.o13@petpals.test', 'Pepper', 11], ['olivia.o16@petpals.test', 'Bella', 15], ['emily@petpals.test', 'Luna', 19], ['tom.o17@petpals.test', 'Max', 23], ['lisa.o18@petpals.test', 'Coco', 27]]
        .forEach(([email, petName, ago], i) => { const w = g(email, petName); if (w) add(w, 'closed', { slot: closedAt(pro, w[1], ago), pay: i % 3 === 1 ? 'clinic' : 'online', confirmed: i !== 1 }); });
    } else {
      const list = shuffle(near.slice(0, 12));
      const next = () => list.shift();
      const w1 = next(); if (w1) cases.push(vetCase(pro, w1.owner, w1.pet, 'new', { created: now - (20 + rand() * 120) * 60e3 }));
      const w2 = next(); if (w2) cases.push(vetCase(pro, w2.owner, w2.pet, 'est'));
      for (let k = 0; k < 4; k++) { const w = next(); if (!w) break; const s = vetSlot(pro, w.pet, shuffle([0, 1, 2, 3, 4, 5, 6]), shuffle(['09:00', '10:30', '12:00', '14:00', '15:30'])); if (s) cases.push(vetCase(pro, w.owner, w.pet, 'booked', { slot: s, slots: [s.toISOString()] })); }
      for (let k = 0; k < 5; k++) { const w = next() || near[k]; if (!w) break; cases.push(vetCase(pro, w.owner, w.pet, 'closed', { slot: closedAt(pro, w.pet, 3 + k * 6), confirmed: k !== 0 })); }
    }
    vet.cases.push(...cases);
    // monthly plans signed by owners nearby (Emily with GreenPaw: her "Call the vet" button calls them; Anna can still sign)
    const signed = isGreen
      ? [['emily@petpals.test', 'Luna', 'health', 140, true], ['sara.o13@petpals.test', 'Pepper', 'senior', 25, false], ['david.o14@petpals.test', 'Simba', 'health', 200, true], ['lisa.o18@petpals.test', 'Coco', 'young', 90, true]]
        .map(([email, petName, plan, days, paid]) => { const o = ownerBy(email); return o && petOf(o, petName) ? { owner: o, pet: petOf(o, petName), plan, days, paid } : null; }).filter(Boolean)
      : near.filter(({ owner }) => owner.email !== 'anna.kim@petpals.test' && !vet.contracts.some((k) => k.ownerId === owner.id)).slice(0, 2)
        .map(({ owner, pet }, k) => ({ owner, pet, plan: pet.species === 'dog' && Number(pet.birth?.slice(0, 4)) > new Date().getFullYear() - 2 ? 'young' : k ? 'senior' : 'health', days: 40 + k * 70, paid: true }));
    signed.forEach(({ owner, pet, plan, days, paid }) => vet.contracts.push({
      id: `vkw${(++vSeq).toString(36)}`, clinicId: pro.id, ownerId: owner.id, owner: { name: owner.name, img: owner.img }, pet: { name: pet.name, img: pet.img },
      planId: plan, plan: { key: plan, name: '', price: PLAN_PRICE[plan] }, since: now - days * 864e5, status: 'active', paid,
    }));
    // insurance policies sold through the clinic's profile
    if (VET_INSURANCE) signed.slice(0, isGreen ? 2 : 1).forEach(({ owner, pet }, k) => {
      const tier = ['comfort', 'basic', 'max'][k % 3];
      vet.policies.push({ id: `vpw${(++vSeq).toString(36)}`, clinicId: pro.id, ownerId: owner.id, owner: { name: owner.name, img: owner.img }, pet: { name: pet.name }, tier, price: INS[tier], at: now - (6 + k * 9) * 864e5 });
    });
  });

  /* ---------- 5. salons and trainers: their client cards (visit history, skills) from the bookings ---------- */
  const clientKey = (o) => `m-${o.ownerId}:${o.pet}`;
  pros.filter((p) => p.role === 'groomer' || p.role === 'trainer').forEach((pro) => {
    const mine = mk.offers.filter((o) => o.pro.id === pro.id && o.status === 'accepted').sort((a, b) => (a.from < b.from ? -1 : 1));
    const cards = {};
    mine.forEach((o) => {
      const k = clientKey(o);
      const owner = owners.find((x) => x.id === o.ownerId);
      const pet = petOf(owner, o.pet);
      const paid = mk.payments[o.id]?.status === 'captured';
      if (pro.role === 'groomer') {
        const c = cards[k] || (cards[k] = { pet: o.pet, species: o.species, breed: pet?.breed || '', size: o.size || 'M', img: o.petImg, owner: 'm-' + o.id, phone: owner?.phone || '',
          memo: pet?.traits?.includes('shy') ? 'Shy — give time to settle' : '', allergies: pet?.healthTags?.includes('allergy') ? (pet.health || '').split('.')[0] : '', history: [] });
        c.owner = 'm-' + o.id;
        if (paid) c.history.unshift({ offerId: o.id, date: o.from, services: o.services || ['fullGroom'], price: o.price, before: o.petImg, after: pet?.photos?.[1] || o.petImg });
      } else {
        const c = cards[k] || (cards[k] = { pet: o.pet, breed: pet?.breed || '', age: Math.max(0, new Date().getFullYear() - Number(pet?.birth?.slice(0, 4) || new Date().getFullYear())), img: o.petImg,
          owner: 'm-' + o.id, phone: owner?.phone || '', courses: [{ id: 'c1', program: Object.entries(pro.programs || {}).find(([, v]) => v.on && v.kind === 'private')?.[0] || 'obedience', done: 0, payments: [], startedAt: null }],
          skills: { sit: 2, down: 1, stay: 1, recall: 1, leash: 1, place: 0, leaveIt: 0, social: 1 }, goals: o.svc === 'training' ? 'Loose-leash walking, calm around other dogs.' : '', homework: '', history: [] });
        c.owner = 'm-' + o.id;
        if (paid) {
          const crs = c.courses[0];
          crs.done += 1; crs.startedAt = crs.startedAt || o.from;
          crs.payments.push({ amount: o.price, date: o.from });
          c.skills.leash = Math.min(5, c.skills.leash + 1); c.skills.sit = Math.min(5, c.skills.sit + 1);
          const [topic, report, homework] = pick(W.lessons);
          c.history.unshift({ date: o.from, program: crs.program, topic, report, homework });
          c.homework = homework;
        }
      }
    });
    if (pro.role === 'groomer') { ls.set(userKey(pro.id, 'clients'), cards); ls.set(userKey(pro.id, 'appts'), []); } else { ls.set(userKey(pro.id, 'students'), cards); ls.set(userKey(pro.id, 'sessions'), []); }
  });

  // Mia's salon listing (the other salons got theirs with their account, lib/demoUusimaa.js)
  if (mia && !ls.get(userKey(mia.id, 'salon'), null)) {
    ls.set(userKey(mia.id, 'salon'), { pets: ['dog', 'cat'], sizes: ['S', 'M', 'L', 'XL'], skills: ['anxious', 'puppy', 'breedCuts'], place: 'salon', mobileKm: 10, years: 8,
      about: 'A small, calm salon in Tikkurila: one groomer, one pet at a time, no cages. Nervous dogs get extra time and treats; every visit ends with before / after photos.',
      photos: ['photo-1516734212186-a967f81ad0d7', 'photo-1552053831-71594a27632d', 'photo-1548199973-03cce0bbc87b'].map((x) => unsplash(x, 900)),
      showWorks: true, hiddenWorks: [], autoRemind: true, rebookWeeks: 6, remindText: '' });
  }

  /* ---------- 6. every process to try out with the main demo accounts (added 2026-12-14) ----------
     a dispute waiting for the walker · a dispute settled with half the money back · a booking the owner cancelled ·
     a booking the provider cancelled (the request is open again, another walker answered) · direct offers declined
     and expired · a salon that asks the owner to pick another time · a salon time picked and waiting for the salon ·
     an "ask trainers nearby" request with two course plans · an "ask clinics nearby" case with two estimates ·
     a question before booking · a fresh request nobody answered yet · a request a sitter turned down. */
  const L = (en, ru) => (RU ? ru : en);
  const extraOpen = []; // requests to show on the job board right away (the owners' dashboards publish them too)
  // the first of the given days / times (ONE time per day) that is free for both the pet and the provider
  const findSeries = (pet, pro, options, times, min) => { for (const days of options) for (const t of times) { const s = series(pet, pro, days, [t], min); if (s) return s; } return null; };
  const say = (id, who, text, ts, extra = {}) => { const m = { ...msgAt(who, text, ts), ...extra }; mk.threads[id] = [...(mk.threads[id] || []), m].sort((a, b) => a.ts - b.ts); return m; };
  const unread = (id, who, n = 1) => { mk.read[`${who}:${id}`] = Math.max(0, (mk.threads[id] || []).length - n); };
  const seen = (id) => { const n = (mk.threads[id] || []).length; mk.read[`owner:${id}`] = n; mk.read[`pro:${id}`] = n; };
  const reqOf = (owner, id) => reqs[owner.id].find((r) => r.id === id);
  // back to "not paid yet" (book() may have captured it and added reviews)
  const unpaid = (id) => {
    const p = mk.payments[id];
    ['charged', 'fee', 'net', 'capturedAt', 'paidOutAt', 'payoutId'].forEach((k) => delete p[k]);
    mk.reviews = mk.reviews.filter((x) => x.offerId !== id); mk.ownerReviews = mk.ownerReviews.filter((x) => x.offerId !== id);
    return p;
  };
  const boardJob = (owner, pet, r) => extraOpen.push({ id: 'own-' + r.id, ownerId: owner.id, owner: owner.name, ownerImg: owner.img, verified: true, pet: pet.name, species: pet.species, petImg: pet.img,
    svc: r.svc, from: r.from, to: r.to, time: r.time, where: r.where === 'home' ? 'owner' : 'sitter', geo: owner.geo, budget: { amount: r.budget ?? null, kind: r.budgetKind }, notes: r.notes, postedAt: r.postedAt, offers: 0,
    ...(r.reach ? { reach: r.reach } : {}), checklist: mk.checklists[r.id]?.items || [] });
  const newReq = (owner, pet, data) => { const r = { id: ++reqSeq, market: 'FI', pet: pet.name, notes: '', addr: owner.addr, geo: owner.geo, precision: 'house', status: 'searching', offers: 0, shared: true, budget: null, budgetKind: 'price', ...data }; reqs[owner.id].push(r); return r; };
  const offerOn = (owner, pet, r, pro, price, ts, extra = {}) => {
    const o = { id: newOfferId(), jobId: 'own-' + r.id, reqId: r.id, demo: false, market: 'FI', ownerId: owner.id, owner: owner.name, ownerImg: owner.img, pet: pet.name, petImg: pet.img, species: pet.species,
      svc: r.svc, from: r.from, to: r.to, time: r.time, where: r.where === 'home' ? 'owner' : 'sitter', budget: { amount: r.budget ?? null, kind: r.budgetKind }, pro: pro.who, price: r2(price), amount: r2(price), cur: 'EUR', status: 'pending', ts, ...extra };
    mk.offers.push(o); mk.threads[o.id] = mk.threads[o.id] || [];
    return o;
  };
  // a direct job offer (owner → one provider), like lib/invites.js send()
  const directOffer = ({ owner, pet, pro, svc, d1, d2 = d1, time, price, text, where = 'owner', at, extra = {} }) => {
    const r = newReq(owner, pet, { svc, from: ymd(dayAt(d1)), to: ymd(dayAt(d2)), time, where: where === 'owner' ? 'home' : 'sitter', notes: pet.care || '', private: true, postedAt: at, ...(extra.req || {}) });
    const id = `id${(++offSeq).toString(36).padStart(4, '0')}`;
    const o = { id, jobId: 'own-' + r.id, reqId: r.id, demo: false, invite: true, market: 'FI', ownerId: owner.id, owner: owner.name, ownerImg: owner.img, pet: pet.name, petImg: pet.img, species: pet.species,
      svc, from: r.from, to: r.to, time, where, budget: { amount: null, kind: 'price' }, notes: r.notes, pro: pro.who, price: r2(price), amount: r2(price), cur: 'EUR', method: owner.card,
      status: 'invited', ts: at, expiresAt: at + 24 * 3600e3, ...(extra.offer || {}) };
    mk.offers.push(o);
    mk.threads[id] = [{ ...msgAt('owner', text, at), invite: id }];
    seen(id);
    return o;
  };
  const crText = { plans: L('My plans changed', 'Изменились планы') };

  // 6.1 Emily ↔ Jake: Emily says the walk was too short — the money is frozen until Jake answers (Jake: «Resolve»)
  if (E && jake) {
    const luna = petOf(E, 'Luna');
    const sl = findSeries(luna, jake, [[-2], [-3]], ['12:00', '13:00', '14:00', '15:00'], 60);
    if (sl) {
      const o = book({ pro: jake, owner: E, pet: luna, svc: 'walking', slots: sl, price: sitPrice(jake, 'walking', 60), where: 'home', review: false, competitors: false });
      const p = unpaid(o.id);
      const log = mk.visitLog[o.id]?.[1];
      if (log) log.endedAt = log.startedAt + 22 * 60e3; // what the owner saw in the app: 22 minutes
      const text = L('The walk was 22 minutes instead of an hour — the app shows it.', 'Прогулка была 22 минуты вместо часа — это видно в приложении.');
      const m = say(o.id, 'owner', L(`⚠️ There’s a problem: ${text}`, `⚠️ Есть проблема: ${text}`), sl[0].end.getTime() + 5 * 3600e3);
      Object.assign(p, { status: 'disputed', doneAt: sl[0].end.getTime() + 10 * 60e3, dispute: { text, at: m.ts } });
      seen(o.id); unread(o.id, 'pro');
    }
  }
  // 6.2 Mike ↔ Katja: a settled dispute — Katja gave half of the price back
  if (mike && katja) {
    const rocky = petOf(mike, 'Rocky');
    const sl = findSeries(rocky, katja, [[-9], [-10], [-8], [-12]], ['10:00', '14:00', '15:00'], 60);
    if (sl) {
      const o = book({ pro: katja, owner: mike, pet: rocky, svc: 'walking', slots: sl, price: sitPrice(katja, 'walking', 60), where: 'home', review: false, competitors: false });
      const p = unpaid(o.id);
      const text = L('Rocky came back without his harness — it was left in the park.', 'Рокки вернулся без шлейки — её оставили в парке.');
      const m1 = say(o.id, 'owner', L(`⚠️ There’s a problem: ${text}`, `⚠️ Есть проблема: ${text}`), sl[0].end.getTime() + 3 * 3600e3);
      const m2 = say(o.id, 'pro', L('I’m really sorry! I couldn’t find it — I gave you half of the price back for a new one.', 'Мне очень жаль! Не нашла её — вернула вам половину стоимости на новую.'), m1.ts + 18 * 3600e3);
      say(o.id, 'owner', L('Thank you, that’s fair 👍', 'Спасибо, это честно 👍'), m2.ts + 3600e3);
      const back = r2(p.amount / 2), charged = r2(p.amount - back);
      Object.assign(p, { status: 'captured', doneAt: sl[0].end.getTime() + 10 * 60e3, dispute: { text, at: m1.ts }, charged, fee: r2(charged * fee), net: r2(charged - charged * fee), capturedAt: m2.ts,
        refunded: back, resolvedAt: m2.ts, resolution: { refund: back, by: 'pro', at: m2.ts } });
      seen(o.id);
    }
  }
  // 6.3 Anna ↔ Mark: Anna cancelled a home visit in time — the money came back in full
  if (A && mark) {
    const mochi = petOf(A, 'Mochi');
    const sl = findSeries(mochi, mark, [[6], [5], [7]], ['12:00', '14:00', '16:00'], 30);
    if (sl) {
      const o = book({ pro: mark, owner: A, pet: mochi, svc: 'sitting', slots: sl, price: sitPrice(mark, 'sitting', 30), where: 'home', review: false, competitors: false });
      const at = now - 5 * 3600e3;
      const note = L('We are staying home that day after all.', 'В этот день мы всё-таки остаёмся дома.');
      Object.assign(o, { status: 'cancelled', cancelledFrom: 'accepted', cancelReason: 'plans', cancelNote: note, cancelledAt: at, ts: at });
      const p = mk.payments[o.id];
      Object.assign(p, { status: 'refunded', refunded: p.amount, cancelledAt: at });
      Object.assign(reqOf(A, o.reqId), { status: 'cancelled', reason: 'plans', note, refund: p.amount, pro: mark.who, price: p.amount });
      say(o.id, 'owner', L(`❌ Sorry, this request is cancelled. Reason: ${crText.plans}.\n${note}`, `❌ Извините, эта заявка отменена. Причина: ${crText.plans}.\n${note}`), at);
      say(o.id, 'pro', L('No problem, thanks for telling me early! Say hi to Mochi 🐱', 'Без проблем, спасибо, что предупредили заранее! Привет Мочи 🐱'), at + 40 * 60e3);
      seen(o.id); unread(o.id, 'owner');
    }
  }
  // 6.4 Lisa ↔ Katja: Katja fell ill and cancelled — Lisa got the money back, the request is open again and Jake answered
  if (lisa && katja && jake) {
    const coco = petOf(lisa, 'Coco');
    const sl = findSeries(coco, katja, [[4], [5], [3]], ['09:00', '11:00', '15:00'], 60);
    if (sl) {
      const o = book({ pro: katja, owner: lisa, pet: coco, svc: 'walking', slots: sl, price: sitPrice(katja, 'walking', 60), where: 'home', review: false, competitors: false });
      const at = now - 3 * 3600e3;
      Object.assign(o, { status: 'cancelled', cancelledFrom: 'accepted', cancelledBy: 'pro', cancelReason: 'sick', cancelNote: L('Flu — the doctor says a week at home.', 'Грипп — врач сказал неделю дома.'), cancelledAt: at, ts: at });
      const p = mk.payments[o.id];
      Object.assign(p, { status: 'refunded', refunded: p.amount, cancelledAt: at });
      say(o.id, 'pro', L('I’m so sorry — I’m ill and can’t walk Coco that day. I cancelled, the money comes back in full.', 'Простите, пожалуйста, — я заболела и не смогу погулять с Коко в этот день. Отменила, деньги вернутся полностью.'), at);
      seen(o.id); unread(o.id, 'owner');
      const r = reqOf(lisa, o.reqId);
      const ts = now - 50 * 60e3;
      const j = offerOn(lisa, coco, r, jake, sitPrice(jake, 'walking', 60), ts);
      say(j.id, 'pro', L('Hi Lisa! I saw Katja had to cancel — I can walk Coco at the same time 🐕', 'Здравствуйте, Лиза! Видел, что Катя отменила — могу погулять с Коко в то же время 🐕'), ts);
      mk.read[`pro:${j.id}`] = 1; mk.read[`owner:${j.id}`] = 0;
      boardJob(lisa, coco, r);
    }
  }
  // 6.5 direct offers: Anna → Sofia declined (busy), Olivia → Katja nobody answered in time (expired)
  if (A && sofia) {
    const bruno = petOf(A, 'Bruno');
    const o = directOffer({ owner: A, pet: bruno, pro: sofia, svc: 'boarding', d1: 9, d2: 11, time: '10:00–17:00', where: 'sitter', price: sitPrice(sofia, 'boarding') * 2, at: now - 26 * 3600e3,
      text: L('Hi Sofia! Could Bruno stay with you for two nights? He is calm at home.', 'Здравствуйте, София! Сможет Бруно пожить у вас две ночи? Дома он спокойный.') });
    Object.assign(o, { status: 'declined', declineReason: 'busy', declineNote: L('Two guests already on those dates', 'На эти даты уже два гостя') });
    say(o.id, 'pro', L('Sorry Anna, I have two dogs staying already on those dates. Ask me again for January!', 'Извините, Анна, на эти даты у меня уже живут две собаки. Напишите мне про январь!'), now - 20 * 3600e3);
    seen(o.id); unread(o.id, 'owner');
  }
  if (olivia && katja) {
    const milo = petOf(olivia, 'Milo');
    if (milo) {
      const o = directOffer({ owner: olivia, pet: milo, pro: katja, svc: 'sitting', d1: 8, time: '18:00–18:30', price: sitPrice(katja, 'sitting', 30), at: now - 30 * 3600e3,
        text: L('Hi Katja! Could you feed Milo one evening next week?', 'Здравствуйте, Катя! Сможете покормить Майло один вечер на следующей неделе?') });
      o.status = 'expired'; o.expiresAt = now - 6 * 3600e3;
      mk.read[`pro:${o.id}`] = 0;
    }
  }
  // 6.6 Anna → Mia directly: the time Anna asked for is taken — Mia asks her to pick another one in the salon calendar
  if (A && mia) {
    const mochi = petOf(A, 'Mochi');
    const g = groomPlan(mia, mochi);
    const svcInfo = { services: g.svcs, size: mochi.size, flags: [] };
    const day = [6, 7, 5].find((n) => worksAt(mia, dayAt(n, '10:00'), plus(dayAt(n, '10:00'), g.min))) ?? 6; // a day the salon works
    const o = directOffer({ owner: A, pet: mochi, pro: mia, svc: 'grooming', d1: day, time: `10:00–${hm(plus(dayAt(day, '10:00'), g.min))}`, where: 'sitter', price: g.price, at: now - 7 * 3600e3,
      text: L('Hi Mia! Could Mochi come for a bath and nails on this day at 10?', 'Здравствуйте, Мия! Можно Мочи на мытьё и когти в этот день к 10?'), extra: { req: svcInfo, offer: svcInfo } });
    Object.assign(o, { askPick: true, len: g.min });
    say(o.id, 'pro', L('Hi Anna! 10:00 is taken that day, sorry — please pick a free time in my calendar 📅', 'Здравствуйте, Анна! В 10:00 в этот день уже занято, извините — выберите, пожалуйста, свободное время в моём календаре 📅'), now - 5 * 3600e3, { reschedule: o.id });
    seen(o.id); unread(o.id, 'owner');
  }
  // 6.7 Emily ↔ Mia: Emily picked one of the salon's times and paid (frozen) — Mia has to confirm it
  if (E && mia) {
    const luna = petOf(E, 'Luna');
    const g = groomPlan(mia, luna);
    const times = ['10:00', '13:00', '15:30'];
    const sl = oneSlot(luna, mia, [5, 6, 4], times, g.min);
    if (sl) {
      const day = sl[0].start;
      const slots = times.map((t) => { const s = dayAt(Math.round((T0Of(day) - T0().getTime()) / 864e5), t); return { start: s.toISOString(), end: plus(s, g.min).toISOString() }; });
      const pickJ = { start: sl[0].start.toISOString(), end: sl[0].end.toISOString() };
      const r = newReq(E, luna, { svc: 'grooming', from: ymd(day), to: ymd(day), time: span(sl[0].start, sl[0].end), where: 'sitter', notes: L('Luna is scared of the dryer — towel only, please.', 'Луна боится фена — только полотенце, пожалуйста.'),
        services: g.svcs, size: luna.size, flags: [], postedAt: now - 28 * 3600e3 });
      const ts = now - 22 * 3600e3;
      const o = offerOn(E, luna, r, mia, g.price, ts, { services: g.svcs, size: luna.size, flags: [], slots, pick: pickJ });
      say(o.id, 'pro', L('Hi Emily! Here are my free times that day — tap the one that suits you.', 'Здравствуйте, Эмили! Вот свободное время в этот день — выберите удобное.'), ts, { slots });
      const when = new Intl.DateTimeFormat(RU ? 'ru' : 'en', { weekday: 'short', day: 'numeric', month: 'short' }).format(sl[0].start) + ', ' + hm(sl[0].start);
      const m = say(o.id, 'owner', L(`I’d like ${when} 🙂`, `Мне подходит ${when} 🙂`), now - 2 * 3600e3, { pick: pickJ });
      mk.payments[o.id] = { id: o.id, offerId: o.id, reqId: r.id, market: 'FI', cur: 'EUR', svc: 'grooming', pet: luna.name, owner: E.name, ownerId: E.id, pro: { id: mia.id, role: mia.role, name: mia.name },
        amount: r2(g.price), method: E.card, from: r.from, to: r.to, time: r.time, status: 'held', heldAt: m.ts };
      take(mia.id, sl[0].start, sl[0].end); take(luna.key, sl[0].start, sl[0].end);
      seen(o.id); unread(o.id, 'pro');
    }
  }
  // 6.8 Emily asked trainers nearby in her own words — Lena and one more trainer answered with a course plan
  if (E && lena) {
    const luna = petOf(E, 'Luna');
    const r = newReq(E, luna, { svc: 'training', from: ymd(dayAt(3)), to: ymd(dayAt(3)), time: '', where: 'home', reach: 25, postedAt: now - 20 * 3600e3,
      notes: L('Luna barks and lunges at other dogs on walks. I want calm walks and a reliable recall.', 'Луна лает и кидается на других собак на прогулке. Хочу спокойные прогулки и надёжный подзыв.') });
    const other = pros.filter((p) => p.role === 'trainer' && p.id !== lena.id).sort((a, b) => km(a.geo, E.geo) - km(b.geo, E.geo))[0];
    const topics = RU ? ['Знакомство и оценка', 'Внимание на хозяина', 'Встреча с собакой на дистанции', 'Подзыв в парке'] : ['Meeting and assessment', 'Focus on the owner', 'Passing a dog at a distance', 'Recall in the park'];
    [[lena, 4, 3, L('Hi Emily! Reactive dogs are my speciality. Here is a 4-session plan — we start at your home.', 'Здравствуйте, Эмили! Реактивные собаки — моя специализация. Вот план на 4 занятия, начнём у вас дома.')],
      [other, 3, 4, L('Hello! I would do 3 sessions, the first one in a quiet park near you.', 'Добрый день! Предлагаю 3 занятия, первое — в тихом парке рядом с вами.')]].filter(([p]) => p).forEach(([pro, n, d, text], k) => {
      const l = lesson(pro);
      const s = oneSlot(luna, pro, [d, d + 1, d + 2], ['18:00', '17:00', '19:00'], l.min);
      if (!s) return;
      const plan = { course: null, title: L(`Calm walks — ${n} sessions`, `Спокойная прогулка — ${n} занятия`), sessions: topics.slice(0, n).map((topic) => ({ topic, min: l.min })), first: s[0].start.toISOString() };
      const ts = now - (14 - k * 6) * 3600e3;
      const o = offerOn(E, luna, r, pro, l.price * n, ts, { plan, from: ymd(s[0].start), to: ymd(s[0].start), time: span(s[0].start, s[0].end) });
      say(o.id, 'pro', text, ts);
      mk.read[`pro:${o.id}`] = 1; mk.read[`owner:${o.id}`] = k ? 0 : 1;
    });
    boardJob(E, luna, r);
  }
  // 6.9 Emily ↔ Mark: a question before booking anything (a general chat)
  if (E && mark) {
    const id = `d${E.id}_${mark.id}`;
    mk.dms[id] = { id, market: 'FI', ownerId: E.id, owner: E.name, ownerImg: E.img, pro: mark.who, ts: now - 4 * 3600e3 };
    mk.threads[id] = [];
    say(id, 'owner', L('Hi Mark! Do you also take dogs, or only cats? Luna can’t be alone for long.', 'Здравствуйте, Марк! Вы берёте и собак, или только кошек? Луне тяжело долго быть одной.'), now - 4 * 3600e3);
    say(id, 'pro', L('Hi! Mostly cats, but calm dogs are fine for home visits. Send me the dates 🙂', 'Здравствуйте! В основном кошки, но к спокойным собакам тоже прихожу на дом. Пришлите даты 🙂'), now - 3 * 3600e3);
    seen(id); unread(id, 'owner');
  }
  // 6.10 Anna: a home-visit request posted 25 minutes ago — no answers yet (sitters see it on the job board)
  if (A) {
    const mochi = petOf(A, 'Mochi');
    const r = newReq(A, mochi, { svc: 'sitting', from: ymd(dayAt(16)), to: ymd(dayAt(17)), time: '18:00–18:30', where: 'home', budget: 18, budgetKind: 'day', postedAt: now - 25 * 60e3,
      notes: L('Two evening visits: wet food, litter, ¼ Vetmedin at 18:00.', 'Два вечерних визита: влажный корм, лоток, ¼ Ветмедина в 18:00.') });
    mk.checklists[r.id] = { items: checklistOf(mochi, 'sitting'), done: {} };
    boardJob(A, mochi, r);
  }
  // 6.11 David's request: Katja turned it down (too far) — it waits for other sitters
  if (david && katja) {
    const simba = petOf(david, 'Simba');
    if (simba) {
      const r = newReq(david, simba, { svc: 'sitting', from: ymd(dayAt(10)), to: ymd(dayAt(11)), time: '09:00–09:30', where: 'home', budget: 16, budgetKind: 'day', postedAt: now - 9 * 3600e3,
        notes: L('Morning visits for Simba: food, water, litter.', 'Утренние визиты к Симбе: корм, вода, лоток.') });
      const o = offerOn(david, simba, r, katja, sitPrice(katja, 'sitting', 30) * 2, now - 6 * 3600e3, { price: null, amount: null });
      Object.assign(o, { refusedFrom: 'new', status: 'refused', refuseReason: 'far', refuseNote: L('Too far from my other visits that morning', 'Слишком далеко от других моих визитов в то утро') });
      boardJob(david, simba, r);
    }
  }
  // 6.12 Anna asked clinics nearby: Bruno keeps sneezing — GreenPaw and one more clinic sent estimates
  if (A && green) {
    const bruno = petOf(A, 'Bruno');
    const v2 = pros.filter((p) => p.isVet && p.id !== green.id).sort((a, b) => km(a.geo, A.geo) - km(b.geo, A.geo))[0];
    const s1 = vetSlot(green, bruno, [1, 2], ['15:00', '15:30', '16:00']), s2 = vetSlot(green, bruno, [2, 3], ['10:00', '10:30']);
    const answers = [
      { clinicId: green.id, clinic: green.name.split(' · ').pop(), lines: vetLines([['exam', 55], ['Nasal swab', 30, true], ['pain', 18, true]]), slots: [s1, s2].filter(Boolean).map((d) => d.toISOString()), slotMode: 'pick',
        note: L('Probably a mild cold or something stuck in the nose — we will check.', 'Скорее всего лёгкая простуда или что-то попало в нос — посмотрим.'), at: now - 3 * 3600e3 },
      ...(v2 ? [{ clinicId: v2.id, clinic: v2.name.split(' · ').pop(), lines: vetLines([['exam', 49], ['blood', 45, true]]), slots: [], slotMode: 'free3', note: '', at: now - 90 * 60e3 }] : []),
    ];
    vet.cases.unshift({ id: `vcw${(++vSeq).toString(36)}`, clinicId: null, clinic: '', open: true, geo: A.geo, reach: 25, answers, passed: [],
      ownerId: A.id, owner: vetOwner(A), pet: vetPet(bruno), text: L('Bruno has been sneezing a lot for three days, sometimes with a little blood. Eats and plays normally.', 'Бруно третий день много чихает, иногда с капелькой крови. Ест и играет как обычно.'),
      photos: [], urgency: 'days', createdAt: now - 5 * 3600e3, status: answers.length ? 'est' : 'new' }); // answered → the owner compares (as sendEstimate does)
  }

  /* ---------- save ---------- */
  const ownerReqs = ls.get('petpals:ownerRequests', {}) || {};
  owners.forEach((o) => { ls.set(userKey(o.id, 'requests'), reqs[o.id]); ownerReqs[o.id] = reqs[o.id].filter((r) => r.shared); });
  ls.set('petpals:ownerRequests', ownerReqs);
  // what is on the job board: open requests only (the owners' dashboards publish the same when opened)
  const open = ls.get('petpals:openRequests', {}) || {};
  owners.forEach((o) => { open[o.id] = (open[o.id] || []).filter((j) => reqs[o.id].some((r) => 'own-' + r.id === j.id && !mk.offers.some((x) => x.reqId === r.id && x.status === 'accepted'))); });
  // Anna's new boarding request is open too
  if (A) {
    const r = reqs[A.id].find((x) => x.svc === 'boarding' && x.pet === 'Mochi' && x.status === 'searching' && !mk.offers.some((o) => o.reqId === x.id && o.status === 'accepted'));
    const mochi = petOf(A, 'Mochi');
    if (r) open[A.id] = [...(open[A.id] || []), { id: 'own-' + r.id, ownerId: A.id, owner: A.name, ownerImg: A.img, verified: true, pet: 'Mochi', species: 'cat', petImg: mochi.img, svc: 'boarding',
      from: r.from, to: r.to, time: r.time, where: 'sitter', geo: A.geo, budget: { amount: 40, kind: 'night' }, notes: r.notes, postedAt: r.postedAt, offers: 3, checklist: mk.checklists[r.id]?.items || [] }];
  }
  extraOpen.forEach((j) => { open[j.ownerId] = [...(open[j.ownerId] || []).filter((x) => x.id !== j.id), j]; });
  ls.set('petpals:openRequests', open);
  Object.values(mk.threads).forEach((th) => th.sort((a, b) => a.ts - b.ts)); // a chat reads in time order
  ls.set('petpals:market', mk);
  ls.set('petpals:vet', vet);
  ls.set('petpals:vetSeed', 1);

  /* ---------- providers can withdraw: a bank account each (the history already has payouts), and a salon that is a
     company has a valid Y-tunnus — without it the payout button stays off (lib/company.js) ---------- */
  pros.forEach((p, i) => {
    const a = readAccount(p.id), pr = a.profile || {};
    if (!readPayout(a)) writeAccount(p.id, { payout: { type: 'bank', holder: `${pr.first || ''} ${pr.last || ''}`.trim(), iban: demoIban(i), bic: 'NDEAFIHH' } });
    const c = ls.get(userKey(p.id, 'company'), null);
    if ((c?.entity || (p.role === 'groomer' ? 'company' : 'private')) === 'company' && !c?.ytunnus) ls.set(userKey(p.id, 'company'), { entity: 'company', ytunnus: demoYTunnus(i), alv: true });
  });
}

/* A Finnish IBAN that passes the checksum (FIkk + 14 digits) */
function demoIban(i) {
  const bban = String(15723500000000 + (i + 1) * 104729).padStart(14, '0').slice(0, 14);
  const mod = (str) => [...str].reduce((r, ch) => (r * 10 + Number(ch)) % 97, 0);
  const iban = `FI${String(98 - mod(bban + '151800')).padStart(2, '0')}${bban}`;
  return isIban(iban) ? iban : 'FI2112345600000785';
}
/* A Y-tunnus with a valid check digit (7 digits, weights 7 9 10 5 8 4 2, mod 11; remainder 1 is never issued) */
function demoYTunnus(i) {
  for (let n = i; ; n++) {
    const d = String(2345678 + n * 7919).slice(0, 7);
    const r = [7, 9, 10, 5, 8, 4, 2].reduce((a, k, j) => a + k * Number(d[j]), 0) % 11;
    if (r !== 1) return `${d}-${r === 0 ? 0 : 11 - r}`;
  }
}
