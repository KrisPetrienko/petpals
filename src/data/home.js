/* PetPals — the service categories of the home page search (names: t('svc.<id>')). Providers and requests are
   real accounts (lib/pros.js, the job board), not static data. */

const data = {
  /* name: t('svc.<id>'), description: t('svc.<id>.desc') */
  services: [
    { id: 'all',      icon: 'layout-grid' },
    { id: 'sitting',  icon: 'home' },
    { id: 'walking',  icon: 'footprints' },
    { id: 'boarding', icon: 'bed-double' },
    { id: 'grooming', icon: 'scissors' },
    { id: 'vet',      icon: 'stethoscope' },
    { id: 'training', icon: 'graduation-cap' },
  ],
};

export const { services } = data;
