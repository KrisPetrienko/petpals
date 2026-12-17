/* PetPals — reviews owners leave after a completed job, shared through the marketplace store (lib/market.js),
   so the provider sees them in their cabinet and everyone sees the updated rating.

   m.reviews: [{ id, offerId, reqId, pro: { id, role, name }, ownerId, owner, ownerImg, pet, svc,
                 rating (1–5), aspects, tags, text, recommend, date (YYYY-MM-DD), ts, reply? }]
   One review per booking (writing it again replaces it).
   Rating = the provider's starting rating (demo accounts come with one) + every review here. */
import { readMarket, sameProvider, updateMarket } from './market.js';

const r1 = (n) => Math.round(n * 10) / 10;
const ymd = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

export const reviews = {
  /** Owner reviews a booking (offer) */
  add(offer, owner, review) {
    updateMarket((m) => {
      m.reviews = (m.reviews || []).filter((x) => x.offerId !== offer.id);
      m.reviews.push({
        id: 'rv' + Date.now().toString(36), offerId: offer.id, reqId: offer.reqId ?? null,
        pro: { id: offer.pro.id, role: offer.pro.role, name: offer.pro.name },
        ownerId: owner.id, owner: owner.name, ownerImg: owner.img, pet: offer.pet, svc: offer.svc,
        ...review, date: ymd(new Date()), ts: Date.now(),
      });
    });
  },
  /** Provider answers a review publicly: shown under the review on their profile; replyTs tells the review's author
      there is a (new or edited) answer — their dashboard notifies them once per answer */
  reply(id, text) {
    updateMarket((m) => { const x = (m.reviews || []).find((r) => r.id === id); if (x) { x.reply = text; x.replyTs = Date.now(); } });
  },
};

/* ---------- The other way: providers rate the owner after a paid job ----------
   m.ownerReviews: [{ id, offerId, ownerId, owner, pro: { id, role, name, img }, svc, pet, rating (1–5), text, date, ts }]
   One per job. Shown to other providers on the owner's profile (job board, the sitter cabinet's client card) and to
   the owner in their dashboard (a notification + their rating). */
export const ownerReviews = {
  add(payment, pro, { rating, text }) {
    updateMarket((m) => {
      m.ownerReviews = (m.ownerReviews || []).filter((x) => x.offerId !== payment.offerId);
      m.ownerReviews.push({
        id: 'orv' + Date.now().toString(36), offerId: payment.offerId, ownerId: payment.ownerId || null, owner: payment.owner,
        pro: { id: pro.id, role: pro.role, name: pro.name, img: pro.img || '' }, svc: payment.svc, pet: payment.pet,
        rating, text: String(text || '').trim(), date: ymd(new Date()), ts: Date.now(),
      });
    });
  },
};
/** The providers' review of the owner for one job, or null */
export const ownerReviewOf = (m, offerId) => (m.ownerReviews || []).find((r) => r.offerId === offerId) || null;
/** Reviews of one owner (account id), newest first */
export const reviewsOfOwner = (m, ownerId) => (m.ownerReviews || []).filter((r) => ownerId && r.ownerId === ownerId).sort((a, b) => b.ts - a.ts);
/** An owner's rating from providers: { rating (one decimal) | null, count } */
export function ownerRating(m, ownerId) {
  const list = reviewsOfOwner(m, ownerId);
  return { rating: list.length ? r1(list.reduce((s, r) => s + r.rating, 0) / list.length) : null, count: list.length };
}

/** Reviews of one provider (identity { id, role }) */
export const reviewsFor = (m, pro) => (m.reviews || []).filter((r) => sameProvider(r.pro, pro));
/** Reviews one owner wrote (their account id), optionally only about one provider (account id) */
export const reviewsBy = (m, ownerId, proId) => (m.reviews || []).filter((r) => r.ownerId && r.ownerId === ownerId && (!proId || r.pro?.id === proId));
/** The review of one booking (offer), or null */
export const reviewOf = (m, offerId) => (m.reviews || []).find((r) => r.offerId === offerId) || null;

/**
 * Rating of a provider: their starting rating (card: { rating, reviews }) + reviews from owners.
 * baseSplit: how the starting reviews spread over 5★…1★ (demo cabinets have one; otherwise it's estimated).
 * → { rating (one decimal, null without any), count, split: [5★, 4★, 3★, 2★, 1★] }
 */
export function ratingOf(card, list, baseSplit) {
  const baseN = card?.reviews || 0;
  const baseR = card?.rating ?? null;
  let split = baseSplit ? [...baseSplit] : [0, 0, 0, 0, 0];
  if (!baseSplit && baseN && baseR != null) {
    // estimate: the starting reviews were 5★ and 4★ in the proportion that gives the starting rating
    const n5 = Math.max(0, Math.min(baseN, Math.round(baseN * (baseR - 4))));
    split = [n5, baseN - n5, 0, 0, 0];
  }
  list.forEach((r) => { const k = 5 - Math.min(5, Math.max(1, Math.round(r.rating))); split[k] += 1; });
  const count = baseN + list.length;
  const sum = (baseR ?? 0) * baseN + list.reduce((s, r) => s + r.rating, 0);
  return { rating: count ? r1(sum / count) : null, count, split };
}

/** Rating of a provider account right now (reads the marketplace) */
export const liveRating = (card, pro, baseSplit) => ratingOf(card, reviewsFor(readMarket(), pro), baseSplit);
