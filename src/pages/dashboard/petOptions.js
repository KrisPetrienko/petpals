/* What an owner can pick for a pet, per species: breed suggestions, health, feeding and character.
   Keys are stored with the pet (healthTags, feedTags, traits); their texts live in the dash-* locales
   ('dash.health.<key>', 'dash.feed.<key>', 'dash.trait.<key>'). The breed is typed by hand. */

export const HEALTH = {
  dog: ['healthy', 'meds', 'allergy', 'sensitiveTummy', 'joints', 'chronic', 'senior', 'afterSurgery'],
  cat: ['healthy', 'meds', 'allergy', 'sensitiveTummy', 'urinary', 'chronic', 'senior', 'afterSurgery'],
  bird: ['healthy', 'meds', 'featherLoss', 'chronic', 'senior'],
  rabbit: ['healthy', 'meds', 'teeth', 'sensitiveTummy', 'chronic', 'senior'],
  other: ['healthy', 'meds', 'chronic', 'senior', 'specialCare'],
};
export const FEEDING = {
  dog: ['dry', 'wet', 'natural', 'raw', 'vetDiet'],
  cat: ['dry', 'wet', 'natural', 'vetDiet'],
  bird: ['seeds', 'pellets', 'fruitVeg'],
  rabbit: ['hay', 'pellets', 'greens'],
  other: ['special', 'fruitVeg', 'live'],
};
export const FEED_TIMES = [1, 2, 3, 4];
export const TRAITS_OF = {
  dog: ['dogs', 'cats', 'kids', 'shy', 'energetic', 'calm', 'leash', 'house', 'alone', 'barks', 'chews'],
  cat: ['cats', 'dogs', 'kids', 'shy', 'energetic', 'calm', 'litter', 'scratches', 'cuddly', 'indoor'],
  bird: ['tame', 'talks', 'noisy', 'flies', 'shy'],
  rabbit: ['tame', 'litter', 'chews', 'shy', 'calm'],
  other: ['tame', 'shy', 'calm', 'nocturnal'],
};

