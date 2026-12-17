/* Radar scale ("Top rated near you", components/NearRadar.jsx): which rings to draw and how far the radar reaches.

   The radar zooms itself to where the people are: when most of them are close (hundreds within 1 km in a big city),
   a smaller ring set is used so the close ones spread over the radar instead of piling up around "you". People beyond
   the radar's edge stay on it — as dots on the rim in their direction — and the rim says how many are further away.
   The visitor can zoom in / out by hand (one ring set per step), between the smallest set and the search radius. */

/* Ring sets: three round distances (km); the last one is the radar's edge */
export const RING_SETS = [[0.25, 0.5, 1], [0.5, 1, 2], [1, 2, 3], [1, 3, 5], [2, 5, 10], [5, 10, 15], [5, 10, 25], [10, 25, 50], [25, 50, 100], [50, 100, 200]];

/** Ring set that covers a radius: the smallest whose edge reaches it (huge radii: rounded up to hundreds) */
export function ringsFor(km) {
  const set = RING_SETS.find((r) => r[2] >= km - 1e-9);
  if (set) return set;
  const top = Math.ceil(km / 100) * 100;
  return [top / 4, top / 2, top];
}

/* Auto zoom: the edge must hold at least this share of the people (and never fewer than the photos) */
export const AUTO_SHARE = 0.6;

/**
 * The ring sets the radar may use for a search radius: from the smallest up to the one covering the radius.
 * → [ring set, …] (index 0 = closest zoom)
 */
export function zoomSteps(km) {
  const full = ringsFor(km);
  const i = RING_SETS.indexOf(full);
  return i < 0 ? [...RING_SETS, full] : RING_SETS.slice(0, i + 1);
}

/**
 * Auto zoom step for these distances: no more people than photos → the search radius; otherwise the smallest ring
 * set whose edge holds AUTO_SHARE of the people (at least
 * `minPeople` of them — the photos); few people or a spread-out crowd → the whole search radius.
 * dists: km of everyone on the radar; km: the search radius; → index in zoomSteps(km)
 */
export function autoZoom(dists, km, minPeople = 10) {
  const steps = zoomSteps(km);
  const sorted = [...dists].filter((d) => d != null).sort((a, b) => a - b);
  // everyone fits as a photo (they step aside for each other) → keep the search radius the visitor chose
  if (sorted.length <= minPeople) return steps.length - 1;
  const need = Math.min(sorted.length, Math.max(minPeople, Math.ceil(sorted.length * AUTO_SHARE)));
  const reach = sorted[need - 1]; // the edge must reach this far
  const i = steps.findIndex((r) => r[2] >= reach - 1e-9);
  return i < 0 ? steps.length - 1 : i;
}

/**
 * Where a person sits: % from the centre of the stage. sqrt spreads the close ones (where most of the choice is);
 * nobody on top of "you" (minR); beyond the edge → on the rim band (rimR), so they stay visible in their direction.
 */
export function radiusOf(d, edge, { minR = 20, rimR = 48.5 } = {}) {
  if (d > edge + 1e-9) return rimR;
  return Math.max(minR, 50 * Math.sqrt(Math.max(d, 0) / edge));
}

/** How many people in each ring's belt, and how many beyond the edge */
export function beltCounts(dists, rings) {
  const counts = rings.map((r, i) => dists.filter((d) => d > (i ? rings[i - 1] : -1) + 1e-9 && d <= r + 1e-9).length);
  return { counts, beyond: dists.filter((d) => d > rings[rings.length - 1] + 1e-9).length };
}
