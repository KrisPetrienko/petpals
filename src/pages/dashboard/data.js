/* Owner dashboard — reference + demo data (kept in memory; replace with API calls when the backend exists).
   User-written content (chat messages, pet notes) is shown as-is, the UI around it is translated. */
import { unsplash as U } from '../../lib/utils.js';

export const SERVICES = {
  walking: { key: 'chip.svc.walking', icon: 'footprints' },
  sitting: { key: 'chip.svc.sitting', icon: 'home' },
  boarding: { key: 'chip.svc.boarding', icon: 'bed-double' },
  grooming: { key: 'chip.svc.grooming', icon: 'scissors' },
  training: { key: 'chip.svc.training', icon: 'graduation-cap' },
  vetVisit: { key: 'dash.svc.vetVisit', icon: 'stethoscope' },
  taxi: { key: 'dash.svc.taxi', icon: 'car' } };
export const SPECIES = { dog: '🐶', cat: '🐱', bird: '🐦', rabbit: '🐰', other: '🐾' };
export const SPECIES_PLACEHOLDER = {
  dog: U('photo-1517849845537-4d257902454a'), cat: U('photo-1573865526739-10659fec78a5'),
  bird: U('photo-1452570053594-1b985d6ea890'), rabbit: U('photo-1585110396000-c9ffd4e4b308'), other: U('photo-1504450874802-0ba2bcd9b5ae'),
};
/* awaiting: the provider marked the job done, the owner confirms · disputed: the owner reported a problem (see lib/payments.js)
   invited: a direct job offer waits for the chosen provider · inviteDeclined: they said no / didn't answer in time (lib/invites.js) */
/* amber = waiting for me, purple = waiting for someone else, green = booked */
export const STATUS = { expired: 'pill--muted', invited: 'pill--secondary', picked: 'pill--secondary', inviteDeclined: 'pill--amber', searching: 'pill--secondary', offers: 'pill--amber', confirmed: 'pill--accent', awaiting: 'pill--amber', disputed: 'pill--red', completed: 'pill--muted', cancelled: 'pill--red' };
export const PAY_STATUS = { held: 'pill--amber', paid: 'pill--accent', refund: 'pill--red' };
export const ACTIVE = ['invited', 'inviteDeclined', 'searching', 'offers', 'picked', 'confirmed', 'awaiting', 'disputed'];
/* Active requests by who has to move: the owner (choose / confirm / republish), someone else (providers answering,
   the salon confirming a time, a dispute), or nobody — booked */
export const NEED_ME = ['offers', 'awaiting', 'inviteDeclined'];
export const WAITING = ['searching', 'invited', 'picked', 'disputed'];
/* needs me: choose / confirm / republish — or the provider cancelled my booking and I haven't seen it yet */
export const needsMe = (r) => NEED_ME.includes(r.status) || !!(r.proCancel && !r.proCancel.seen && ['searching', 'offers'].includes(r.status));
export const groupOf = (r) => (needsMe(r) ? 'need' : WAITING.includes(r.status) ? 'wait' : r.status === 'confirmed' ? 'ok' : null);
export const tabOf = (r) => (ACTIVE.includes(r.status) ? 'active' : r.status === 'completed' ? 'past' : 'cancelled');
export const reqStart = (r) => new Date(`${r.from}T${String(r.time || '').slice(0, 5) || '23:59'}`); // no time: the whole day
export const ASPECTS = ['punctual', 'care', 'comm'];
export const REVIEW_TAGS = ['punctual', 'photos', 'happy', 'tidy', 'friendly', 'again'];
export const CANCEL_REASONS = ['plans', 'otherSitter', 'sick', 'dates', 'other'];
/* Services whose requests carry a daily care checklist for the sitter (see ChecklistEditor.jsx) */
export const CHECKLIST_SVCS = ['boarding', 'sitting'];
/* Where the job happens is part of these services: in-home sitting = the sitter comes to the owner,
   boarding = the pet stays at the sitter's. The other services ask "Where?" in the request form */
export const FIXED_WHERE = { sitting: 'home', boarding: 'sitter' };
/* Services priced by the provider's own price list: the owner names no budget (budgetKind 'price') */
export const PRICE_LIST_SVCS = ['grooming', 'training', 'vetVisit'];

export const DEFAULT_AVATAR = U('photo-1494790108377-be9c29b29330', 300);

export const initialProfile = {
  first: 'Anna', last: 'Kim', email: 'anna.kim@example.com', phone: '+358 40 214 7788', birth: '1992-06-14',
  langs: 'English, Korean', country: 'FI', city: 'Vantaa', addr: 'Tikkurilantie 44 B 12', zip: '01300', access: 'Door code 4521#, keys with the concierge',
  emName: 'Daniel Kim', emPhone: '+358 40 300 1212',
};

export const initialPets = () => [
  { name: 'Mochi', species: 'cat', breed: 'British Shorthair', birth: `${new Date().getFullYear() - 3}-03-14`, weight: 4.2, sex: 'female', neut: 'yes',
    photos: [U('photo-1514888286974-6c03e2ca1dba'), U('photo-1574158622682-e40e69881006'), U('photo-1495360010541-f48722b34f7d')],
    traits: ['shy', 'litter', 'cats'], healthTags: ['meds', 'chronic'], feedTags: ['wet'], feedTimes: 2, health: 'Heart murmur — 1/4 Vetmedin at 9:00 with food.',
    care: 'Wet food 2× a day (Royal Canin), litter cleaned daily, loves feather wand.', vet: 'GreenPaw Vet', vacc: '2026-04-02' },
  { name: 'Bruno', species: 'dog', breed: 'Beagle', birth: `${new Date().getFullYear() - 5}-08-02`, weight: 13.5, sex: 'male', neut: 'yes',
    photos: [U('photo-1543466835-00a7907e9de1'), U('photo-1505628346881-b72b27e84530'), U('photo-1537151625747-768eb6cf92b2')],
    traits: ['energetic', 'dogs', 'kids', 'leash'], healthTags: ['healthy'], feedTags: ['dry'], feedTimes: 2, health: 'No known allergies.',
    care: '2 walks a day, 45 min each. Dry food 180 g morning & evening.', vet: 'GreenPaw Vet', vacc: '2026-02-18' },
];

export const initialPayMethods = () => [
  { type: 'Visa', last4: '4242', exp: '09/28', name: 'Anna Kim', style: 'lime', def: true },
  { type: 'Mastercard', last4: '8810', exp: '11/27', name: 'Anna Kim', style: 'lilac', def: false },
];
