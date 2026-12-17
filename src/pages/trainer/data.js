/* Dog trainer cabinet — constants and the default courses of a new trainer */
import { unsplash as U } from '../../lib/utils.js';

export const TR = { first: 'Lena', last: 'P.', img: U('photo-1544005313-94ddf0286df2', 160) };
export const SKILLS = ['sit', 'down', 'stay', 'recall', 'leash', 'place', 'leaveIt', 'social'];
export const LOCATIONS = ['park', 'home', 'studio', 'online'];
export const PLACE_ADDR = { park: 'Jokipuisto, Vantaa', studio: 'Valkoisenlähteentie 51, Vantaa', online: '' };

/* Courses: kind private|group, number of sessions, minutes, course price, max dogs (group).
   name: optional own name (else the translated 'tr.prog.<key>'); custom courses always have a name. */
export const initialPrograms = () => ({
  puppy: { on: true, kind: 'group', sessions: 6, min: 60, price: 150, capacity: 6 },
  obedience: { on: true, kind: 'private', sessions: 8, min: 60, price: 320, capacity: 1 },
  leash: { on: true, kind: 'private', sessions: 4, min: 45, price: 160, capacity: 1 },
  reactivity: { on: true, kind: 'private', sessions: 6, min: 60, price: 300, capacity: 1 },
  tricks: { on: false, kind: 'group', sessions: 4, min: 45, price: 80, capacity: 8 },
});
