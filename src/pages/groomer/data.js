/* Groomer (salon) cabinet — constants and the default price list of a new salon */
import { unsplash as U } from '../../lib/utils.js';

export const GR = { first: 'Mia', last: 'T.', salon: 'Fluff & Shine', img: U('photo-1534528741775-53994a69daeb', 160) };
export const SIZES = ['S', 'M', 'L', 'XL'];
/* Price-list groups (the «Меню салона» sections); a custom service without a group is an extra */
export const GROUPS = ['care', 'hygiene', 'extra'];
export const STD_GROUP = { fullGroom: 'care', haircut: 'care', bath: 'care', deshed: 'care', nails: 'hygiene', ears: 'hygiene', teeth: 'hygiene', spa: 'extra' };
export const groupOf = (k, v) => v?.group || STD_GROUP[k] || 'extra';

/* Price list: price per size + duration in minutes */
export const initialPrices = () => ({
  fullGroom: { on: true, min: 90, price: { S: 45, M: 60, L: 80, XL: 100 } },
  bath: { on: true, min: 45, price: { S: 20, M: 30, L: 40, XL: 55 } },
  haircut: { on: true, min: 60, price: { S: 35, M: 45, L: 60, XL: 80 } },
  deshed: { on: true, min: 45, price: { S: 25, M: 35, L: 45, XL: 60 } },
  nails: { on: true, min: 15, price: { S: 10, M: 10, L: 12, XL: 15 } },
  ears: { on: true, min: 10, price: { S: 8, M: 8, L: 10, XL: 10 } },
  teeth: { on: true, min: 15, price: { S: 12, M: 12, L: 15, XL: 15 } },
  spa: { on: false, min: 30, price: { S: 30, M: 40, L: 50, XL: 65 } },
});
