/* How a provider is named and pictured to owners, and which panel each role uses. */
/* Name shown to owners: "First Last" (+ " · Salon" for groomers) */
export const displayName = (profile = {}) => [`${profile.first || ''} ${profile.last || ''}`.trim(), profile.business].filter(Boolean).join(' · ');
/* Photos uploaded from the computer are big data URLs — they are not copied into every offer */
export const shareableImg = (img, fallback) => (img && (!img.startsWith('data:') || img.length < 150000) ? img : fallback);
/* Which panel each role uses */
