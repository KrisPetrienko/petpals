/* PetPals markets — the rules of each country the service runs in.

   Everything that differs between countries lives here, so the rest of the code asks "what are the rules of this
   user's / offer's / payment's market?" instead of hard-coding Finland. Users, requests, offers and payments carry
   `market` (a code below); data saved before markets existed has none and belongs to DEFAULT_MARKET.

   Adding a country = adding one block below (+ its payment provider, legal texts and translations). Services are
   local (a walker in Helsinki never takes a job in Kyiv), so markets don't mix: each one has its own users, prices
   in its own currency and its own rules.

   Money: amounts are stored in the market's `currency`. For Finland that is EUR — the same as every amount saved so
   far. The currency switch in the top bar only changes how prices are SHOWN, never what is charged; it offers the
   market's `displayCurrencies`. */

export const MARKETS = {
  FI: {
    code: 'FI',
    country: 'FI',                       // ISO 3166 country (country pickers, addresses)
    currency: 'EUR',                     // prices, holds, charges and payouts
    displayCurrencies: ['EUR'],          // offered in the top-bar currency switch (only one → the switch is hidden);
                                         // add 'USD', 'UAH' to show converted prices again
    languages: ['fi', 'sv', 'en'],       // UI languages offered for this market, first = default
    phoneCode: '+358',
    payouts: ['bank', 'card', 'paypal', 'mobilepay'], // where providers can receive their earnings
    fee: 0.10,                           // PetPals commission, taken from the provider's side
    confirmHours: 48,                    // owner's time to confirm or object after the provider marks the job done
    freeCancelHours: 24,                 // owner cancels earlier than this before the start → full refund
    lateCancelShare: 0.5,                // later → this share of the price goes to the provider as compensation
    inviteHours: 24,                     // provider's time to answer a direct job offer (or until the job starts)
    referralBonus: 10,                   // "invite a friend": the friend gets it on sign-up, the inviter after the friend's first paid booking (lib/referrals.js)
  },
};

export const DEFAULT_MARKET = 'FI';

/** The rules of a market by code — unknown / missing code → the default market */
export const marketOf = (code) => MARKETS[code] || MARKETS[DEFAULT_MARKET];

/** Market code of anything that may carry one (user, request, job, offer, payment) — old data → default */
export const marketCodeOf = (x) => (x?.market && MARKETS[x.market] ? x.market : DEFAULT_MARKET);

/** The rules that apply to a user / request / offer / payment */
export const rulesOf = (x) => marketOf(marketCodeOf(x));

