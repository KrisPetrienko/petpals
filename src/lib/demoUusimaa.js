/* PetPals — the demo accounts all over Uusimaa (Finland): 5 providers of every kind of care (pet sitting, dog walking,
   boarding, grooming, training, vet clinics) in different towns, and 26 owners with their pets and a few open requests.
   createUusimaaDemo() makes the accounts (called from resetDemo in lib/users.js); the bookings, chats, payments and
   reviews between them are made afterwards by lib/demoWorld.js. All use the demo password.
   Addresses are real and come with their map coordinates (looked up once with OpenStreetMap), so they are on the map
   at once, offline too. Request dates are relative to the day the demo is built. */
import { ls, unsplash, ymd } from './utils.js';
import { fuzzGeo } from './geo.js';
import { initialServices } from '../pages/provider/data.js';
import { initialPrices } from '../pages/groomer/data.js';
import { initialPrograms } from '../pages/trainer/data.js';

const FI = (addr, zip, city, lat, lng, phone) => ({ addr, zip, city, country: 'FI', phone, geo: { lat, lng }, precision: 'house', geoOf: `${addr}, ${zip} ${city}, FI` });
const inDays = (n) => { const d = new Date(); d.setDate(d.getDate() + n); return ymd(d); };

/* Sitter cabinet settings: services on with their prices (EUR), the pets they take, radius, about */
const sit = (services, pets, about, radius = 5) => ({ ...initialServices(), services, pets, about, radius, instant: true });
const W = (price, min = 60) => ({ on: true, price, unit: 'walk', min });
const S = (price, unit = 'visit', min = 60) => ({ on: true, price, unit, ...(unit === 'visit' ? { min } : {}) });
const B = (price) => ({ on: true, price, unit: 'day' });
const OFF = (price, unit) => ({ on: false, price, unit });

/* Unsplash photo ids: people (w = woman, m = man), places, pets */
export const PH = {
  w1: 'photo-1494790108377-be9c29b29330', m1: 'photo-1507003211169-0a1dd7228f2d', w2: 'photo-1438761681033-6461ffad8d80', m2: 'photo-1500648767791-00dcc994a43e',
  w3: 'photo-1544005313-94ddf0286df2', w4: 'photo-1517841905240-472988babdf9', w5: 'photo-1534528741775-53994a69daeb', m3: 'photo-1506794778202-cad84cf45f1d',
  w6: 'photo-1531123897727-8f129e1688ce', m4: 'photo-1539571696357-5a69c17a67c6', m5: 'photo-1519085360753-af0119f7cbe7', w7: 'photo-1524504388940-b1c1722653e1',
  m6: 'photo-1472099645785-5658abf4ff4e', w8: 'photo-1487412720507-e7ab37603c6f', m7: 'photo-1492562080023-ab3db95bfbce', w9: 'photo-1508214751196-bcfd4ca60f91',
  salon: 'photo-1516734212186-a967f81ad0d7', vet: 'photo-1628009368231-7bb7cfcb0def',
  dog1: 'photo-1587300003388-59208cc962cb', dog2: 'photo-1548199973-03cce0bbc87b', dog3: 'photo-1543466835-00a7907e9de1', dog4: 'photo-1517849845537-4d257902454a',
  dog5: 'photo-1552053831-71594a27632d', dog6: 'photo-1537151625747-768eb6cf92b2', dog7: 'photo-1505628346881-b72b27e84530',
  dog8: 'photo-1561037404-61cd46aa615b', dog9: 'photo-1583511655857-d19b40a7a54e', dog10: 'photo-1477884213360-7e9d7dcc1e48', dog11: 'photo-1596492784531-6e6eb5ea9993',
  cat1: 'photo-1514888286974-6c03e2ca1dba', cat2: 'photo-1573865526739-10659fec78a5', cat3: 'photo-1574158622682-e40e69881006', cat4: 'photo-1495360010541-f48722b34f7d',
  cat5: 'photo-1526336024174-e58f5cdd8e13', rabbit: 'photo-1585110396000-c9ffd4e4b308', bird: 'photo-1452570053594-1b985d6ea890',
};


/* ---------- providers: 5 of every kind ---------- */
const PROVIDERS = [
  // pet sitting
  { key: 'sit1', role: 'sitter', first: 'Helmi', last: 'K.', img: PH.w3, langs: 'Finnish, English', verified: true,
    home: FI('Fleminginkatu 15', '00530', 'Helsinki', 60.1864, 24.9535, '+358 40 101 2201'),
    settings: sit({ sitting: S(18), walking: W(14), boarding: OFF(40, 'day') }, ['dog', 'cat'], 'Pet sitter in Kallio. Home visits, feeding, play and medication.') },
  { key: 'sit2', role: 'sitter', first: 'Ville', last: 'S.', img: PH.m2, langs: 'Finnish, Swedish, English', verified: true,
    home: FI('Leppävaarankatu 3', '02600', 'Espoo', 60.2182, 24.8088, '+358 40 101 2202'),
    settings: sit({ sitting: S(16, 'hr'), walking: OFF(15, 'walk'), boarding: OFF(40, 'day') }, ['cat', 'other'], 'Cats, rabbits and other small pets. Very calm home visits.') },
  { key: 'sit3', role: 'sitter', first: 'Noora', last: 'P.', img: PH.w5, langs: 'Finnish, English', verified: false,
    home: FI('Kauppakaari 1', '04200', 'Kerava', 60.4025, 25.1032, '+358 40 101 2203'),
    settings: sit({ sitting: S(15), walking: W(12), boarding: OFF(35, 'day') }, ['dog', 'cat', 'other'], 'Student of veterinary nursing, loves all animals.') },
  { key: 'sit4', role: 'sitter', first: 'Elsa', last: 'R.', img: PH.w6, langs: 'Swedish, Finnish', verified: true,
    home: FI('Mannerheiminkatu 2', '06100', 'Porvoo', 60.3937, 25.6581, '+358 40 101 2204'),
    settings: sit({ sitting: S(22), walking: W(15), boarding: B(45) }, ['dog', 'cat'], 'Old-town Porvoo, big garden. Daily photo reports.', 10) },
  { key: 'sit5', role: 'sitter', first: 'Antti', last: 'L.', img: PH.m3, langs: 'Finnish', verified: true,
    home: FI('Laurinkatu 50', '08100', 'Lohja', 60.2512, 24.065, '+358 40 101 2205'),
    settings: sit({ sitting: S(14), walking: W(10), boarding: OFF(35, 'day') }, ['dog', 'cat', 'bird'], 'Retired teacher with lots of time for your pets.', 10) },
  // dog walking
  { key: 'walk1', role: 'sitter', first: 'Oskari', last: 'V.', img: PH.m4, langs: 'Finnish, English', verified: true,
    home: FI('Mannerheimintie 100', '00250', 'Helsinki', 60.1885, 24.9178, '+358 40 101 2211'),
    settings: sit({ walking: W(13), sitting: OFF(18, 'visit'), boarding: OFF(40, 'day') }, ['dog'], 'Daily walks in Töölö and Central Park, small groups only.') },
  { key: 'walk2', role: 'sitter', first: 'Iida', last: 'H.', img: PH.w7, langs: 'Finnish, English, German', verified: true,
    home: FI('Tapionaukio 4', '02100', 'Espoo', 60.175, 24.8045, '+358 40 101 2212'),
    settings: sit({ walking: W(15), sitting: S(18), boarding: OFF(40, 'day') }, ['dog'], 'Tapiola & Otaniemi. Long forest walks, GPS route after every walk.') },
  { key: 'walk3', role: 'sitter', first: 'Eetu', last: 'M.', img: PH.m5, langs: 'Finnish', verified: false,
    home: FI('Myyrmäentie 2', '01600', 'Vantaa', 60.2649, 24.8533, '+358 40 101 2213'),
    settings: sit({ walking: W(9, 30), sitting: OFF(15, 'visit'), boarding: OFF(35, 'day') }, ['dog'], 'Quick 30-minute walks around Myyrmäki, evenings and weekends.') },
  { key: 'walk4', role: 'sitter', first: 'Sara', last: 'J.', img: PH.w1, langs: 'Finnish, English', verified: true,
    home: FI('Sibeliuksenkatu 15', '04400', 'Järvenpää', 60.4727, 25.0893, '+358 40 101 2214'),
    settings: sit({ walking: W(12), sitting: S(15), boarding: OFF(35, 'day') }, ['dog', 'cat'], 'Lake Tuusula shore walks. Also feed cats while you are away.') },
  { key: 'walk5', role: 'sitter', first: 'Joonas', last: 'K.', img: PH.m1, langs: 'Finnish, English', verified: true,
    home: FI('Hyrylänkatu 5', '04300', 'Tuusula', 60.3977, 25.0207, '+358 40 101 2215'),
    settings: sit({ walking: W(11), sitting: OFF(15, 'visit'), boarding: OFF(35, 'day') }, ['dog'], 'Big & energetic dogs welcome — running walks on request.') },
  // boarding
  { key: 'board1', role: 'sitter', first: 'Maija', last: 'A.', img: PH.w2, langs: 'Finnish, Swedish', verified: true,
    home: FI('Iso Kylätie 2', '04130', 'Sipoo', 60.3713, 25.2616, '+358 40 101 2221'),
    settings: sit({ boarding: B(38), sitting: S(18), walking: OFF(12, 'walk') }, ['dog', 'cat'], 'Country house with a fenced yard. Max 2 guests at a time.', 15) },
  { key: 'board2', role: 'sitter', first: 'Pekka', last: 'N.', img: PH.m2, langs: 'Finnish', verified: true,
    home: FI('Klaukkalantie 30', '01800', 'Nurmijärvi', 60.3796, 24.7539, '+358 40 101 2222'),
    settings: sit({ boarding: B(32), walking: W(10), sitting: OFF(15, 'visit') }, ['dog'], 'Dog boarding in Klaukkala, forest next door, own dog is friendly.', 15) },
  { key: 'board3', role: 'sitter', first: 'Linnea', last: 'B.', img: PH.w4, langs: 'Swedish, Finnish, English', verified: false,
    home: FI('Asematie 1', '02400', 'Kirkkonummi', 60.12, 24.4401, '+358 40 101 2223'),
    settings: sit({ boarding: B(35), sitting: S(16), walking: OFF(12, 'walk') }, ['cat', 'other', 'bird'], 'Cat & small-pet hotel at home — separate quiet room.', 10) },
  { key: 'board4', role: 'sitter', first: 'Tuomas', last: 'E.', img: PH.m3, langs: 'Finnish, English', verified: true,
    home: FI('Nummelantie 22', '03100', 'Vihti', 60.3981, 24.3306, '+358 40 101 2224'),
    settings: sit({ boarding: B(30), walking: W(10), sitting: OFF(15, 'visit') }, ['dog', 'cat'], 'Lakeside house in Nummela. Pick-up from Helsinki possible.', 20) },
  { key: 'board5', role: 'sitter', first: 'Kaisa', last: 'T.', img: PH.w5, langs: 'Finnish', verified: true,
    home: FI('Keskuskatu 1', '04600', 'Mäntsälä', 60.6348, 25.3171, '+358 40 101 2225'),
    settings: sit({ boarding: B(28), sitting: S(14), walking: W(9) }, ['dog', 'cat', 'other'], 'Farm house, lots of space. Experience with senior pets.', 20) },
  // grooming salons
  { key: 'groom1', role: 'groomer', first: 'Jenni', last: 'L.', business: 'Itis Dog Spa', img: PH.salon, langs: 'Finnish, English', verified: true,
    home: FI('Itäkatu 1', '00930', 'Helsinki', 60.2111, 25.0815, '+358 9 2100 1101'), priceX: 1.1 },
  { key: 'groom2', role: 'groomer', first: 'Petra', last: 'S.', business: 'Espoo Pet Styling', img: PH.w1, langs: 'Finnish, Swedish', verified: true,
    home: FI('Espoonkatu 5', '02770', 'Espoo', 60.207, 24.6562, '+358 9 2100 1102'), priceX: 1 },
  { key: 'groom3', role: 'groomer', first: 'Riikka', last: 'H.', business: 'Hakunila Trim', img: PH.w6, langs: 'Finnish', verified: false,
    home: FI('Hakunilantie 48', '01200', 'Vantaa', 60.2776, 25.1039, '+358 9 2100 1103'), priceX: 0.85 },
  { key: 'groom4', role: 'groomer', first: 'Satu', last: 'K.', business: 'Hyvinkää Grooming', img: PH.salon, langs: 'Finnish', verified: true,
    home: FI('Hämeenkatu 10', '05800', 'Hyvinkää', 60.6332, 24.8637, '+358 9 2100 1104'), priceX: 0.9 },
  { key: 'groom5', role: 'groomer', first: 'Anne', last: 'W.', business: 'Kauniainen Paw Salon', img: PH.w2, langs: 'Swedish, Finnish, English', verified: true,
    home: FI('Kauniaistentie 10', '02700', 'Kauniainen', 60.2089, 24.729, '+358 9 2100 1105'), priceX: 1.25 },
  // dog trainers
  { key: 'train1', role: 'trainer', first: 'Mikael', last: 'R.', img: PH.m1, langs: 'Finnish, English', verified: true,
    home: FI('Vuosaarentie 7', '00980', 'Helsinki', 60.2093, 25.1445, '+358 40 101 2241'), priceX: 1.1 },
  { key: 'train2', role: 'trainer', first: 'Hanna', last: 'O.', img: PH.w3, langs: 'Finnish, Swedish', verified: true,
    home: FI('Kivenlahdentie 10', '02320', 'Espoo', 60.1522, 24.6634, '+358 40 101 2242'), priceX: 1 },
  { key: 'train3', role: 'trainer', first: 'Jari', last: 'P.', img: PH.m5, langs: 'Finnish', verified: false,
    home: FI('Martinlaaksontie 36', '01620', 'Vantaa', 60.2751, 24.8458, '+358 40 101 2243'), priceX: 0.8 },
  { key: 'train4', role: 'trainer', first: 'Minna', last: 'V.', img: PH.w7, langs: 'Finnish, English', verified: true,
    home: FI('Kultasepänkatu 4', '04250', 'Kerava', 60.4009, 25.1075, '+358 40 101 2244'), priceX: 0.9 },
  { key: 'train5', role: 'trainer', first: 'Ella', last: 'G.', img: PH.w4, langs: 'Swedish, Finnish, English', verified: true,
    home: FI('Piispankatu 34', '06100', 'Porvoo', 60.3937, 25.6622, '+358 40 101 2245'), priceX: 1.05 },
  // vet clinics (provider cabinet, vet visits)
  { key: 'vet1', role: 'vet', first: 'Laura', last: 'Mattila', business: 'Kallio Animal Clinic', img: PH.vet, langs: 'Finnish, English', verified: true,
    home: FI('Hämeentie 31', '00500', 'Helsinki', 60.1877, 24.9637, '+358 9 2100 1201'),
    settings: { ...sit({ vetVisit: { on: true, price: 59, unit: 'visit' } }, null, ''), pets: null } },
  { key: 'vet2', role: 'vet', first: 'Erik', last: 'Lindqvist', business: 'Sello Pet Clinic', img: PH.vet, langs: 'Finnish, Swedish, English', verified: true,
    home: FI('Kilonkallio 1', '02610', 'Espoo', 60.2225, 24.7847, '+358 9 2100 1202'),
    settings: { ...sit({ vetVisit: { on: true, price: 52, unit: 'visit' } }, null, ''), pets: null } },
  { key: 'vet3', role: 'vet', first: 'Tiina', last: 'Hakala', business: 'Järvenpää Animal Hospital', img: PH.vet, langs: 'Finnish', verified: true,
    home: FI('Helsingintie 20', '04400', 'Järvenpää', 60.4692, 25.0871, '+358 9 2100 1203'),
    settings: { ...sit({ vetVisit: { on: true, price: 48, unit: 'visit' } }, null, ''), pets: null } },
  { key: 'vet4', role: 'vet', first: 'Marko', last: 'Salminen', business: 'Hyvinkää Vet Center', img: PH.vet, langs: 'Finnish', verified: false,
    home: FI('Uudenmaankatu 20', '05800', 'Hyvinkää', 60.6271, 24.8554, '+358 9 2100 1204'),
    settings: { ...sit({ vetVisit: { on: true, price: 45, unit: 'visit' } }, null, ''), pets: null } },
  { key: 'vet5', role: 'vet', first: 'Anna', last: 'Forsman', business: 'Lohja Small Animal Clinic', img: PH.vet, langs: 'Finnish, Swedish', verified: true,
    home: FI('Karstuntie 2', '08100', 'Lohja', 60.2518, 24.0654, '+358 9 2100 1205'),
    settings: { ...sit({ vetVisit: { on: true, price: 44, unit: 'visit' } }, null, ''), pets: null } },
];

/* ---------- owners with pets and open requests ---------- */
const ago = (months) => ymd(new Date(Date.now() - months * 30.44 * 864e5));
/* What each demo owner filled in about their pet (matches what their requests say): weight, sex, temper, health,
   feeding. Keys are the ones of dashboard/petOptions.js for that species (Lumi the rabbit is stored as 'other'). */
const PET_INFO = {
  Ronja: { weight: 19, traits: ['dogs', 'kids', 'calm', 'house'], healthTags: ['healthy'], feedTags: ['dry'], feedTimes: 2, vacc: ago(4),
    care: 'Dry food 150 g in the morning and evening. Loves carrots as a treat.' },
  Muru: { sex: 'male', weight: 7.5, traits: ['calm', 'cuddly', 'indoor', 'litter'], healthTags: ['sensitiveTummy'], feedTags: ['dry', 'wet'], feedTimes: 2, vacc: ago(7),
    health: 'Sensitive stomach — only his own food, no human food.', care: 'Half a pouch of wet food in the morning, dry food always available. Fresh water every day.' },
  Pippa: { weight: 3.8, traits: ['energetic', 'shy', 'scratches'], healthTags: ['healthy'], feedTags: ['dry'], feedTimes: 2, vacc: ago(7),
    care: 'Shares the dry food bowl with Muru. Hides from strangers at first — give her time.' },
  Rex: { sex: 'male', weight: 36, traits: ['energetic', 'leash', 'barks'], healthTags: ['healthy'], feedTags: ['dry'], feedTimes: 2, vacc: ago(5),
    care: 'Dry food 300 g twice a day, after walks. Fresh water after every walk.' },
  Hilla: { weight: 8, traits: ['calm', 'kids', 'shy'], healthTags: ['meds', 'senior'], feedTags: ['wet', 'vetDiet'], feedTimes: 2, vacc: ago(3),
    health: 'Mild heart murmur — half a tablet of Vetmedin at 8:00 with food. Gets nervous with loud noises (dryer).', care: 'Cardiac diet food twice a day, small portions.' },
  Lumi: { weight: 1.8, traits: ['tame', 'shy', 'calm'], healthTags: ['specialCare'], feedTags: ['special', 'fruitVeg'], feedTimes: 2,
    health: 'Needs 20 minutes of floor time every day; keep cables out of reach.', care: 'Unlimited hay, a handful of greens morning and evening, 1 tbsp of pellets.' },
  Nala: { weight: 24, traits: ['energetic', 'dogs', 'kids', 'chews'], healthTags: ['joints'], feedTags: ['dry'], feedTimes: 3, vacc: ago(11),
    health: 'Limps a little after long runs — no jumping, short breaks on walks.', care: 'Junior dry food three times a day. Eats very fast — use the slow-feeder bowl.' },
  Toffee: { sex: 'male', weight: 9, traits: ['calm', 'kids', 'dogs'], healthTags: ['allergy'], feedTags: ['dry', 'vetDiet'], feedTimes: 2, vacc: ago(6),
    health: 'Skin allergy to chicken — no chicken treats. Snores; avoid heat and long walks on warm days.', care: 'Hypoallergenic dry food 70 g twice a day.' },
  Kide: { sex: 'male', weight: 0.04, traits: ['tame', 'talks', 'flies'], healthTags: ['healthy'], feedTags: ['seeds', 'fruitVeg'], feedTimes: 1,
    care: 'Seed mix every morning, a slice of apple or cucumber every other day. Change the water daily.' },
  Bruno: { sex: 'male', weight: 13, traits: ['energetic', 'dogs', 'barks'], healthTags: ['healthy'], feedTags: ['dry'], feedTimes: 2, vacc: ago(8),
    care: 'Dry food 120 g twice a day — always hungry, please no extra treats.' },
  Musti: { sex: 'male', weight: 9, traits: ['energetic', 'chews', 'kids'], healthTags: ['healthy'], feedTags: ['dry'], feedTimes: 3, vacc: ago(2),
    care: 'Puppy food three times a day. Chews shoes — keep them out of reach.' },
  Sisu: { sex: 'male', weight: 6.5, traits: ['calm', 'cuddly', 'indoor'], healthTags: ['senior', 'urinary'], feedTags: ['wet', 'vetDiet'], feedTimes: 3, vacc: ago(10),
    health: 'Senior cat on a kidney diet — check that he drinks enough.', care: 'Renal wet food in three small meals a day; keep the water fountain on.' },
  Vilma: { weight: 30, traits: ['calm', 'cats', 'kids', 'dogs'], healthTags: ['meds', 'joints'], feedTags: ['dry'], feedTimes: 2, vacc: ago(4),
    health: 'Joint supplement — 1 tablet with breakfast. Walks slowly, no stairs if possible.', care: 'Dry food 250 g twice a day, the supplement with breakfast.' },
};
const pet = (name, species, breed, img, age, extra = {}) => ({
  name, species, breed, birth: `${new Date().getFullYear() - age}-04-10`, weight: null, sex: 'female', neut: 'yes',
  photos: [unsplash(img)], traits: [], healthTags: [], feedTags: [], feedTimes: 2, health: '', care: '', vet: '', vacc: '', ...PET_INFO[name], ...extra,
});
/* More owners (Vantaa — next to the Tikkurila providers —, Helsinki, Espoo and other towns), so every provider has
   real clients close by. They used to be names in the demo cabinets without an account. */
const MORE_PET_INFO = {
  Pepper: { sex: 'male', weight: 8, traits: ['calm', 'cuddly', 'kids'], healthTags: ['allergy', 'senior'], feedTags: ['dry'], feedTimes: 2, vacc: ago(9),
    health: 'Skin allergy (red patches on the belly) — no chicken. Snores, avoid heat.', care: '200 g of hypoallergenic dry food morning and evening. Brings his own bed.' },
  Simba: { sex: 'male', weight: 5.5, traits: ['shy', 'indoor', 'litter'], healthTags: ['meds'], feedTags: ['wet', 'dry'], feedTimes: 2, vacc: ago(6),
    health: 'Half a tablet of Prednisolone at 20:00 in wet food (skin).', care: 'Hides under the bed on the first day — that is normal. Wet food at 8 and 20, dry food always out.' },
  Rocky: { sex: 'male', weight: 31, traits: ['energetic', 'leash', 'dogs'], healthTags: ['healthy'], feedTags: ['dry'], feedTimes: 2, vacc: ago(11),
    care: 'Dry food 350 g twice a day. Pulls at the start of a walk — use the harness.' },
  Bella: { weight: 7, traits: ['cuddly', 'kids', 'dogs', 'cats'], healthTags: ['healthy'], feedTags: ['dry'], feedTimes: 2, vacc: ago(3),
    care: 'Dry food 80 g twice a day. Coat needs brushing every other day.' },
  Milo: { sex: 'male', weight: 6, traits: ['calm', 'cuddly', 'indoor', 'litter'], healthTags: ['healthy'], feedTags: ['wet'], feedTimes: 2, vacc: ago(5),
    care: 'One pouch of wet food morning and evening. Loves the laser toy.' },
  Max: { sex: 'male', weight: 24, traits: ['energetic', 'kids', 'dogs', 'chews'], healthTags: ['healthy'], feedTags: ['dry'], feedTimes: 2, vacc: ago(7),
    care: 'Dry food 220 g twice a day. Ball-crazy, bring the ball on walks.' },
  Coco: { weight: 11, traits: ['cuddly', 'barks', 'house'], healthTags: ['allergy'], feedTags: ['dry', 'vetDiet'], feedTimes: 2, vacc: ago(2),
    health: 'Breathing gets heavy in heat — short walks on warm days. Food allergy: fish only.', care: 'Fish-based dry food 90 g twice a day.' },
  Oscar: { sex: 'male', weight: 12, traits: ['energetic', 'kids', 'barks'], healthTags: ['joints'], feedTags: ['dry'], feedTimes: 2, vacc: ago(8),
    health: 'Long back — no jumping off the sofa, carry him down the stairs.', care: 'Dry food 110 g twice a day.' },
  Daisy: { weight: 6, traits: ['calm', 'cuddly', 'kids'], healthTags: ['healthy'], feedTags: ['wet', 'dry'], feedTimes: 2, vacc: ago(4),
    care: 'Mixed wet and dry food. Eyes cleaned every morning with a wet pad.' },
  Leo: { sex: 'male', weight: 5, traits: ['indoor', 'litter', 'shy'], healthTags: ['senior', 'urinary'], feedTags: ['vetDiet'], feedTimes: 3, vacc: ago(10),
    health: 'Urinary diet only — no other food.', care: 'Urinary dry food in three small meals.' },
  Ruby: { weight: 18, traits: ['energetic', 'dogs', 'leash'], healthTags: ['healthy'], feedTags: ['dry'], feedTimes: 2, vacc: ago(5),
    care: 'Border collie — needs a long walk and brain games every day. 170 g dry food twice a day.' },
  Kaapo: { sex: 'male', weight: 12, traits: ['energetic', 'barks', 'house'], healthTags: ['healthy'], feedTags: ['dry'], feedTimes: 2, vacc: ago(6),
    care: 'Dry food 120 g twice a day. Barks at the doorbell, calms down quickly.' },
  Hertta: { weight: 6.5, traits: ['energetic', 'dogs', 'chews'], healthTags: ['healthy'], feedTags: ['dry'], feedTimes: 2, vacc: ago(3),
    care: 'Dry food 70 g twice a day. Escapes artist — keep the gate closed.' },
  Pörrö: { sex: 'male', weight: 27, traits: ['calm', 'kids', 'dogs', 'cats'], healthTags: ['healthy'], feedTags: ['dry'], feedTimes: 2, vacc: ago(9),
    care: 'Dry food 250 g twice a day. Sheds a lot in spring — brush daily.' },
  Kiki: { weight: 3.5, traits: ['talks', 'indoor', 'litter', 'energetic'], healthTags: ['healthy'], feedTags: ['wet', 'dry'], feedTimes: 2, vacc: ago(7),
    care: 'Wet food at 7 and 19. Talks a lot when alone — some play time please.' },
  Rolle: { sex: 'male', weight: 15, traits: ['calm', 'kids', 'dogs'], healthTags: ['healthy'], feedTags: ['dry'], feedTimes: 2, vacc: ago(4),
    care: 'Curly coat, no shedding. Dry food 140 g twice a day.' },
};
Object.assign(PET_INFO, MORE_PET_INFO);

/* a request: svc, pet, from (days ahead), to, where ('home' = at my place / 'sitter'), time, budget EUR | null, kind, notes */
const req = (id, svc, petName, from, to, where, time, budget, budgetKind, notes, extra = {}) => ({ id, svc, pet: petName, from, to, where, time, budget, budgetKind, notes, ...extra });
/* Every owner has a card, a birth date, door / key notes and an emergency contact */
const visa = (last4, exp, style = 'lime') => ({ type: 'Visa', last4, exp, style });
const mc = (last4, exp, style = 'lilac') => ({ type: 'Mastercard', last4, exp, style });
const O = (key, first, last, img, home, birth, card, em, access, pets, reqs = []) => ({ key, first, last, img, home, birth, card, em, access, pets, reqs });
export const OWNERS = [
  O('o1', 'Aleksi', 'Korhonen', PH.m1, FI('Kalevankatu 10', '00100', 'Helsinki', 60.1671, 24.9378, '+358 50 202 3301'), '1986-02-11', visa('3301', '05/29'),
    ['Heta Korhonen', '+358 50 202 9301'], 'Door code 1010, 4th floor, lift.', [pet('Ronja', 'dog', 'Finnish Lapphund', PH.dog1, 3)],
    [req(71001, 'boarding', 'Ronja', 5, 7, 'sitter', '10:00–18:00', 40, 'night', 'Weekend trip to Turku. Ronja is friendly with other dogs, eats twice a day.')]),
  O('o2', 'Sanna', 'Virtanen', PH.w1, FI('Kulosaaren puistotie 10', '00570', 'Helsinki', 60.1865, 24.9953, '+358 50 202 3302'), '1990-07-23', mc('3302', '08/28'),
    ['Kalle Virtanen', '+358 50 202 9302'], 'Keys in the lockbox at the door, code 2468.', [pet('Muru', 'cat', 'Maine Coon', PH.cat1, 6), pet('Pippa', 'cat', 'Domestic shorthair', PH.cat2, 2)],
    [req(71002, 'sitting', 'Muru', 9, 16, 'home', '09:00–10:00', 20, 'day', 'Holiday in Spain — one visit a day for two cats: food, water, litter, some cuddles.')]),
  O('o3', 'Juha', 'Mäkinen', PH.m3, FI('Otaniementie 10', '02150', 'Espoo', 60.1805, 24.8343, '+358 50 202 3303'), '1984-11-02', visa('3303', '01/30'),
    ['Riikka Mäkinen', '+358 50 202 9303'], 'House with a gate — the latch is on the inside.', [pet('Rex', 'dog', 'German Shepherd', PH.dog2, 4)],
    [req(71004, 'training', 'Rex', 4, 4, 'home', '17:00–18:00', null, 'price', 'Pulls on the leash and barks at bikes. Looking for private sessions.')]),
  O('o4', 'Laura', 'Nieminen', PH.w4, FI('Matinkatu 15', '02230', 'Espoo', 60.1577, 24.7387, '+358 50 202 3304'), '1979-04-30', visa('3304', '11/28', 'dark'),
    ['Pekka Nieminen', '+358 50 202 9304'], 'Ring twice, Hilla barks once and then hides.', [pet('Hilla', 'dog', 'Cavalier King Charles', PH.dog3, 7)],
    [req(71005, 'grooming', 'Hilla', 3, 3, 'sitter', '', null, 'price', 'Ears and paws trim, she is a bit anxious with the dryer.', { services: ['bath', 'haircut', 'nails'], size: 'S', flags: ['anxious'] })]),
  O('o5', 'Mikko', 'Heikkinen', PH.m4, FI('Unikkotie 4', '01300', 'Vantaa', 60.2925, 25.0364, '+358 50 202 3305'), '1993-09-15', mc('3305', '03/29'),
    ['Sari Heikkinen', '+358 50 202 9305'], 'Door code 7788#.', [pet('Lumi', 'other', 'Rabbit (Lionhead)', PH.rabbit, 2)],
    [req(71006, 'sitting', 'Lumi', 6, 9, 'home', '08:00–09:00', 15, 'day', 'Rabbit care: fresh hay, greens, water and 20 minutes of floor time daily.')]),
  O('o6', 'Emilia', 'Laine', PH.w5, FI('Koivukylän puistotie 5', '01360', 'Vantaa', 60.3238, 25.0564, '+358 50 202 3306'), '1997-01-19', visa('3306', '06/29'),
    ['Oona Laine', '+358 50 202 9306'], 'Keys with the neighbour in B 4 (Mrs Aho).', [pet('Nala', 'dog', 'Labrador', PH.dog5, 1)]),
  O('o7', 'Tiina', 'Koskinen', PH.w6, FI('Asemantie 4', '04200', 'Kerava', 60.4031, 25.1042, '+358 50 202 3307'), '1988-12-05', mc('3307', '09/28'),
    ['Jari Koskinen', '+358 50 202 9307'], '', [pet('Toffee', 'dog', 'Pug', PH.dog4, 5)],
    [req(71009, 'boarding', 'Toffee', 12, 19, 'sitter', '09:00–19:00', 35, 'night', 'One week boarding over the holiday. Toffee snores and loves the sofa.')]),
  O('o8', 'Ville', 'Järvinen', PH.m5, FI('Seutulantie 12', '04400', 'Järvenpää', 60.4808, 25.0887, '+358 50 202 3308'), '1991-05-27', visa('3308', '02/30'),
    ['Anu Järvinen', '+358 50 202 9308'], 'Door code 3030.', [pet('Kide', 'bird', 'Budgie', PH.bird, 3)],
    [req(71010, 'sitting', 'Kide', 7, 10, 'home', '10:00–10:30', null, 'day', 'Feed the budgie and change the water every morning. Price negotiable.')]),
  O('o9', 'Kaisa', 'Lehtonen', PH.w7, FI('Runeberginkatu 20', '06100', 'Porvoo', 60.3903, 25.6637, '+358 50 202 3309'), '1982-08-08', mc('3309', '12/28'),
    ['Mats Lehtonen', '+358 50 202 9309'], '', [pet('Bruno', 'dog', 'Beagle', PH.dog6, 4)]),
  O('o10', 'Olli', 'Salo', PH.m2, FI('Ervastintie 5', '02400', 'Kirkkonummi', 60.1226, 24.4398, '+358 50 202 3310'), '1995-03-03', visa('3310', '07/29'),
    ['Sanni Salo', '+358 50 202 9310'], '', [pet('Musti', 'dog', 'Mixed breed', PH.dog7, 0)],
    [req(71012, 'training', 'Musti', 8, 8, 'sitter', '18:00–19:00', null, 'price', 'Puppy basics: sit, stay, recall. Group or private both fine.')]),
  O('o11', 'Johanna', 'Ahonen', PH.w2, FI('Uudenmaankatu 5', '05800', 'Hyvinkää', 60.6286, 24.8561, '+358 50 202 3311'), '1975-10-21', mc('3311', '04/29'),
    ['Petteri Ahonen', '+358 50 202 9311'], 'Back door is open in the daytime.', [pet('Sisu', 'cat', 'Norwegian Forest', PH.cat2, 9)]),
  O('o12', 'Petri', 'Rantanen', PH.m3, FI('Tuusulantie 2', '04300', 'Tuusula', 60.4145, 25.0506, '+358 50 202 3312'), '1980-06-12', visa('3312', '10/28'),
    ['Leena Rantanen', '+358 50 202 9312'], 'Key under the flower pot on the left.', [pet('Vilma', 'dog', 'Golden Retriever', PH.dog5, 6)],
    [req(71014, 'boarding', 'Vilma', 4, 6, 'sitter', '08:00–20:00', null, 'night', 'Long weekend — Vilma is calm, ok with cats, needs her joint supplement.')]),
  // Vantaa · Tikkurila
  O('o13', 'Sara', 'Mäkelä', PH.w2, FI('Ratatie 20', '01300', 'Vantaa', 60.2948, 25.0447, '+358 50 202 3313'), '1989-02-14', visa('3313', '05/28'),
    ['Joni Mäkelä', '+358 50 202 9313'], 'Door code 2020, 2nd floor.', [pet('Pepper', 'dog', 'Pug', PH.dog4, 9)]),
  O('o14', 'David', 'Koski', PH.m6, FI('Neilikkatie 9', '01300', 'Vantaa', 60.2989, 25.0331, '+358 50 202 3314'), '1985-09-09', mc('3314', '01/29'),
    ['Emma Koski', '+358 50 202 9314'], 'Keys at the concierge, ask for Koski.', [pet('Simba', 'cat', 'Tabby', PH.cat3, 6)]),
  O('o15', 'Mike', 'Lindholm', PH.m4, FI('Talkootie 5', '01350', 'Vantaa', 60.3037, 25.0602, '+358 50 202 3315'), '1983-12-01', visa('3315', '08/29'),
    ['Sofia Lindholm', '+358 50 202 9315'], '', [pet('Rocky', 'dog', 'Boxer', PH.dog6, 6)]),
  O('o16', 'Olivia', 'Penttinen', PH.w6, FI('Kuusikkotie 6', '01300', 'Vantaa', 60.2884, 25.0291, '+358 50 202 3316'), '1994-04-04', visa('3316', '03/30'),
    ['Ilkka Penttinen', '+358 50 202 9316'], 'Lockbox by the door, code 1987.', [pet('Bella', 'dog', 'Cavapoo', PH.dog9, 3), pet('Milo', 'cat', 'Ragdoll', PH.cat5, 4)]),
  O('o17', 'Tom', 'Hakala', PH.m1, FI('Hiekkaharjuntie 12', '01300', 'Vantaa', 60.3045, 25.0475, '+358 50 202 3317'), '1990-11-30', mc('3317', '06/28'),
    ['Kirsi Hakala', '+358 50 202 9317'], '', [pet('Max', 'dog', 'Labradoodle', PH.dog7, 3)]),
  O('o18', 'Lisa', 'Berg', PH.w3, FI('Jokiniementie 30', '01300', 'Vantaa', 60.2843, 25.0457, '+358 50 202 3318'), '1992-05-18', visa('3318', '09/29'),
    ['Anders Berg', '+358 50 202 9318'], 'Door code 5151.', [pet('Coco', 'dog', 'French Bulldog', PH.dog8, 2)]),
  // Helsinki, Espoo
  O('o19', 'Niko', 'Laaksonen', PH.m7, FI('Hämeentie 60', '00550', 'Helsinki', 60.1955, 24.966, '+358 50 202 3319'), '1996-08-25', visa('3319', '11/29'),
    ['Aada Laaksonen', '+358 50 202 9319'], 'Door code 6060, 5th floor.', [pet('Oscar', 'dog', 'Welsh Corgi', PH.dog10, 4)],
    [req(71016, 'walking', 'Oscar', 2, 2, 'home', '12:00–12:30', 10, 'walk', 'Short lunch walk — no stairs jumping, carry him down.', { walks: [{ t1: '12:00', t2: '12:30' }] })]),
  O('o20', 'Heidi', 'Saarinen', PH.w8, FI('Pohjoinen Hesperiankatu 9', '00260', 'Helsinki', 60.177, 24.925, '+358 50 202 3320'), '1981-03-27', mc('3320', '02/29'),
    ['Ville Saarinen', '+358 50 202 9320'], 'Keys at the café downstairs.', [pet('Daisy', 'dog', 'Shih Tzu', PH.dog11, 5), pet('Leo', 'cat', 'British Shorthair', PH.cat4, 7)],
    [req(71017, 'grooming', 'Daisy', 6, 6, 'sitter', '', null, 'price', 'Summer cut please, short on the body, teddy face.', { services: ['haircut', 'nails'], size: 'S', flags: [] })]),
  O('o21', 'Markus', 'Aalto', PH.m5, FI('Leppävaarankatu 10', '02600', 'Espoo', 60.219, 24.81, '+358 50 202 3321'), '1987-07-07', visa('3321', '12/29'),
    ['Jenna Aalto', '+358 50 202 9321'], '', [pet('Ruby', 'dog', 'Border Collie', PH.dog2, 2)]),
  O('o22', 'Elina', 'Nurmi', PH.w9, FI('Mannerheimintie 50', '00260', 'Helsinki', 60.18, 24.93, '+358 50 202 3322'), '1999-01-12', mc('3322', '07/28'),
    ['Tuula Nurmi', '+358 50 202 9322'], 'Door code 4040.', [pet('Kiki', 'cat', 'Siamese', PH.cat2, 3)]),
  O('o23', 'Sami', 'Peltonen', PH.m2, FI('Kivenlahdentie 5', '02320', 'Espoo', 60.152, 24.66, '+358 50 202 3323'), '1985-05-05', visa('3323', '04/30'),
    ['Maria Peltonen', '+358 50 202 9323'], '', [pet('Rolle', 'dog', 'Lagotto Romagnolo', PH.dog11, 4)]),
  // Kerava, Lohja, Hyvinkää
  O('o24', 'Anni', 'Rautio', PH.w7, FI('Kauppakaari 10', '04200', 'Kerava', 60.404, 25.104, '+358 50 202 3324'), '1991-10-10', mc('3324', '05/29'),
    ['Toni Rautio', '+358 50 202 9324'], '', [pet('Kaapo', 'dog', 'Finnish Spitz', PH.dog1, 5)]),
  O('o25', 'Jussi', 'Lahti', PH.m3, FI('Laurinkatu 40', '08100', 'Lohja', 60.25, 24.068, '+358 50 202 3325'), '1978-02-28', visa('3325', '10/29'),
    ['Hanna Lahti', '+358 50 202 9325'], '', [pet('Hertta', 'dog', 'Jack Russell Terrier', PH.dog10, 3)]),
  O('o26', 'Minna', 'Kivi', PH.w4, FI('Hämeenkatu 20', '05800', 'Hyvinkää', 60.632, 24.861, '+358 50 202 3326'), '1986-06-16', mc('3326', '01/30'),
    ['Paavo Kivi', '+358 50 202 9326'], '', [pet('Pörrö', 'dog', 'Samoyed', PH.dog8, 6)]),
];

const scalePrices = (list, x) => Object.fromEntries(Object.entries(list).map(([k, v]) => [k, { ...v, price: Object.fromEntries(Object.entries(v.price).map(([s, p]) => [s, Math.round(p * x)])) }]));
const scalePrograms = (list, x) => Object.fromEntries(Object.entries(list).map(([k, v]) => [k, { ...v, price: Math.round((v.price * x) / 5) * 5 }]));
/* what owners see under the name: from the kind of provider (sit1 → pet sitter, walk2 → dog walker…) */
const ROLE_KEY = { sit: 'petSitter', walk: 'dogWalker', board: 'homeBoarding', groom: 'groomingSalon', train: 'dogTrainer', vet: 'vetClinic' };
const roleKeyOf = (p) => (p.key === 'sit2' ? 'catSitter' : ROLE_KEY[p.key.replace(/[0-9]+$/, '')]);
const mail = (x) => `${x.first.toLowerCase().normalize('NFKD').replace(/[^a-z]/g, '')}.${x.key}@petpals.test`;
/* Salons: who they are, what they are good at, photos (each its own text — not the same demo text for all) */
const SALON = {
  groom1: { years: 12, skills: ['handScissor', 'breedCuts', 'matted'], about: 'Dog spa in Itäkeskus: two grooming tables, hand-scissoring and breed cuts. Book early for the weekend.' },
  groom2: { years: 6, skills: ['anxious', 'puppy'], about: 'Calm salon in Espoo centre, one dog at a time. First visits for puppies are free of charge.' },
  groom3: { years: 3, skills: ['puppy', 'matted'], about: 'Small salon in Hakunila — washes, de-shedding and quick trims at fair prices.' },
  groom4: { years: 9, skills: ['senior', 'anxious'], about: 'Grooming in Hyvinkää centre. Senior dogs get breaks and a soft table.' },
  groom5: { years: 15, skills: ['breedCuts', 'handScissor', 'anxious'], about: 'Premium salon in Kauniainen: show preparation, hand-stripping, natural products.' },
};

/** Create the Uusimaa accounts (deps from lib/users.js, passed in to keep the modules free of import cycles).
    Called when the demo is (re)built — the whole demo world is made at once (lib/demoWorld.js adds the bookings). */
export function createUusimaaDemo({ signUp, userKey, password }) {
  const open = ls.get('petpals:openRequests', {}) || {};
  const ownerReqs = ls.get('petpals:ownerRequests', {}) || {};
  PROVIDERS.forEach((p) => {
    const email = mail(p);
    const u = signUp({
      email, password, role: p.role, avatar: unsplash(p.img, 200),
      card: { verified: p.verified, roleKey: roleKeyOf(p) },
      profile: { first: p.first, last: p.last, ...(p.business ? { business: p.business } : {}), email, langs: p.langs, ...p.home },
      ...(p.settings ? { settings: p.settings } : {}), radius: p.settings?.radius || 10,
    }, { demo: true, signIn: false });
    if (!u) return;
    if (p.role === 'groomer') {
      ls.set(userKey(u.id, 'prices'), scalePrices(initialPrices(), p.priceX));
      const s = SALON[p.key];
      ls.set(userKey(u.id, 'salon'), { pets: ['dog', 'cat'], sizes: ['S', 'M', 'L', 'XL'], skills: s.skills, place: 'salon', mobileKm: 10, years: s.years, about: s.about,
        photos: [unsplash(PH.salon, 900)], showWorks: true, hiddenWorks: [], autoRemind: true, rebookWeeks: 6, remindText: '' });
    }
    if (p.role === 'trainer') ls.set(userKey(u.id, 'programs'), scalePrograms(initialPrograms(), p.priceX));
  });
  OWNERS.forEach((o, i) => {
    const email = mail(o);
    const u = signUp({
      email, password, role: 'owner', avatar: unsplash(o.img, 200),
      profile: { first: o.first, last: o.last, email, birth: o.birth, langs: 'Finnish, English', access: o.access, emName: o.em[0], emPhone: o.em[1], ...o.home },
      pets: o.pets, cards: [{ ...o.card, name: `${o.first} ${o.last}`, def: true }],
    }, { demo: true, signIn: false });
    if (!u) return;
    const requests = o.reqs.map((r, k) => ({
      ...r, market: 'FI', from: inDays(r.from), to: inDays(r.to), addr: `${o.home.addr}, ${o.home.zip} ${o.home.city}`, geo: o.home.geo, precision: 'house',
      status: 'searching', offers: 0, shared: true, postedAt: Date.now() - (i * 3 + k + 1) * 3600e3,
    }));
    ls.set(userKey(u.id, 'requests'), requests);
    ownerReqs[u.id] = requests;
    // on the job board right away (the owner's dashboard publishes them the same way when opened)
    open[u.id] = requests.map((r) => {
      const p = o.pets.find((x) => x.name === r.pet);
      return {
        id: 'own-' + r.id, ownerId: u.id, owner: `${o.first} ${o.last.charAt(0)}.`, ownerImg: unsplash(o.img, 200), verified: true,
        pet: r.pet, species: p?.species || 'other', petImg: p?.photos[0], svc: r.svc, from: r.from, to: r.to, time: r.time,
        where: r.where === 'home' ? 'owner' : 'sitter', geo: fuzzGeo(o.home.geo), budget: { amount: r.budget ?? null, kind: r.budgetKind },
        notes: r.notes, postedAt: r.postedAt, offers: 0, checklist: [],
        ...(r.services ? { services: r.services, size: r.size, flags: r.flags || [] } : {}),
      };
    });
  });
  ls.set('petpals:openRequests', open);
  ls.set('petpals:ownerRequests', ownerReqs);
}
