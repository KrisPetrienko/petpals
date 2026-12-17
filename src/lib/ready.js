/* PetPals — is this account ready to order or to take work?
   The user's rule (2026-12-14): until the profile is filled in — in every cabinet — and, for an owner, the pets' details,
   nobody can order a service or post a request (owners), or answer / take one (providers).
   The fields are the ones the profile and pet forms already mark as required (dashboard/views/Profile.jsx,
   account/AccountView.jsx, dashboard/modals/PetModal.jsx), so "ready" = those forms saved without errors. */
import { readAccount } from './account.js';
import { ls } from './utils.js';
import { userById, userKey } from './users.js';

const filled = (v) => String(v ?? '').trim().length > 0;

/** Profile fields still empty: owners name / phone / home address; providers also the postcode
    (a vet clinic is checked by its contact person and the clinic's address, kept on the same account profile) */
export function profileMissing(user) {
  if (!user) return [];
  const p = readAccount(user.id).profile || {};
  const keys = ['first', 'last', 'phone', 'addr', 'city', ...(user.role !== 'owner' ? ['zip'] : [])];
  return keys.filter((k) => !filled(p[k]));
}

/** A pet's details still missing (what a sitter / groomer / vet needs): breed (or the kind of animal), birth date or age,
    weight, health and feeding */
export function petMissing(pet) {
  const m = [];
  if (pet.species === 'other' ? !filled(pet.kind) && !filled(pet.breed) : !filled(pet.breed)) m.push('breed');
  if (!pet.birth && !(Number(pet.age) >= 0 && filled(pet.age))) m.push('birth');
  if (!(Number(pet.weight) > 0)) m.push('weight');
  if (!(pet.healthTags || []).length && !filled(pet.health)) m.push('health');
  if (!(pet.feedTags || []).length && !filled(pet.care)) m.push('feed');
  return m;
}

/** { ok, profile: [missing keys], noPets, pets: [{ name, index, missing }] } for this user */
export function readiness(userOrId) {
  const user = typeof userOrId === 'string' ? userById(userOrId) : userOrId;
  if (!user) return { ok: false, profile: [], noPets: false, pets: [] };
  const profile = profileMissing(user);
  if (user.role !== 'owner') return { ok: !profile.length, profile, noPets: false, pets: [] };
  const list = ls.get(userKey(user.id, 'pets'), []) || [];
  const pets = list.map((p, index) => ({ name: p.name, index, missing: petMissing(p) })).filter((x) => x.missing.length);
  const noPets = !list.length;
  return { ok: !profile.length && !noPets && !pets.length, profile, noPets, pets };
}
