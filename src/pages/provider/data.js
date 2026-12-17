/* Provider (sitter / vet) cabinet — constants and the default listing of a new sitter */
import { unsplash as U } from '../../lib/utils.js';
import { marketOf } from '../../lib/markets.js';

export const PRO = { first: 'Katja', last: 'Virtanen', img: U('photo-1580489944761-15a19d654956', 160), km: 5 };

/* Colour group for each service (schedule dots, calendar cells) */
export const KIND = { walking: 'walk', training: 'walk', taxi: 'walk', sitting: 'sit', grooming: 'sit', vetVisit: 'sit', boarding: 'board' };

/* Clients seen in the cabinet: filled in from the owners' requests and bookings (core.jsx) */
export const OWNERS = {};

/* "My listing" of a sitter (shape: lib/sitterProfile.js) */
export const initialServices = () => ({
  services: {
    walking: { on: true, o30: true, o60: true, price: 15, p60: 22 },
    sitting: { on: true, o30: true, o60: false, price: 20, p60: 30 },
    boarding: { on: true, price: 40 },
  },
  radius: 5,
  priceCur: marketOf().currency, // currency the sitter types prices in: the market's (lib/markets.js)
  extra: { on: true, v: 10 },
  pets: ['dog', 'cat', 'other'],
  sizes: ['S', 'M', 'L'],
  skills: ['pills'],
  years: 6,
  about: '6 years of experience with dogs and cats, former vet clinic assistant. Can give medication. Big fenced garden for boarding guests.',
  home: { type: 'house', flags: ['yard', 'nosmoke'], photos: [] },
});
