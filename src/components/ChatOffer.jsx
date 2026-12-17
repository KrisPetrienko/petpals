/* A provider's offer as a card at the top of its chat — the owner decides here, without going to Requests.
   Salon:   who, where (salon address / home visit), the services asked for with their length, size, time, price.
   Trainer: who, where (at the trainer's / at your place), a private lesson with its length, time, price.
   Sitter:  who (+ verified), where — at your home, or for boarding only the postcode area and the distance until the
            booking (the exact address shows once booked); what (walks / visits of N min, every day at …, or boarding),
            when (the days; boarding: drop-off and pick-up) and the price for the whole booking with what one walk /
            visit / night comes to. Once booked: a reminder to fill in "How to get in" and the checklist.
   Owner, pending offer: "Confirm · 45 €" → the booking dialog (ConfirmPayModal: card, terms, money frozen) or
   "Decline" (asked once more). Salon times proposed in the chat: the owner taps a time below instead (ChatSlots).
   The provider sees the same card read-only with the owner's answer.
   Side: the owner's dashboard has d.acceptOffer, the provider cabinets d.myOffers. */
import { useState } from 'react';
import Icon from './Icon.jsx';
import { distKm, profileGeo } from '../lib/geo.js';
import { offerEur } from '../lib/market.js';
import { proById } from '../lib/pros.js';
import { pickOf } from '../lib/slots.js';
import { SITTER_SVCS } from '../lib/users.js';
import { CHECKLIST_SVCS } from '../pages/dashboard/data.js';
import { useDash, useFmt } from '../pages/dashboard/shared.jsx';

const hhmm = (d) => `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
const toMin = (s) => { const [h, m] = String(s).trim().slice(0, 5).split(':').map(Number); return h * 60 + (m || 0); };
const dayDiff = (a, b) => Math.round((new Date(b + 'T12:00') - new Date(a + 'T12:00')) / 864e5);

/** When a salon visit / a trainer's lesson takes place, as the provider's calendar books it: the requested start +
    the length (salon: the services asked for from its price list; trainer: a private lesson). "10:00–13:15" or null */
export function offerSpan(o) {
  if (!o || !['groomer', 'trainer'].includes(o.pro?.role)) return null;
  const p = proById(o.pro.id);
  const t1 = String(o.time || '').split(/[–-]/)[0].trim().slice(0, 5);
  if (!/^\d\d:\d\d$/.test(t1)) return null;
  const mins = o.pro.role === 'trainer' ? Number(o.plan?.sessions?.[0]?.min) || p?.offers?.training?.lessonMin || 60
    : (o.services || []).reduce((s, k) => s + ((p?.listing?.menu || []).find((x) => x.k === k)?.min || 0), 0);
  const start = new Date(`${o.from}T${t1}`);
  return mins ? `${hhmm(start)}–${hhmm(new Date(start.getTime() + mins * 60e3))}` : t1;
}

/** The kind of card for this offer: 'salon' | 'trainer' | 'sitter', or null (vet / taxi, direct job offers) */
const kindOf = (o) => (!o || o.invite ? null
  : o.pro?.role === 'groomer' ? 'salon' : o.pro?.role === 'trainer' ? 'trainer'
  : o.pro?.role === 'sitter' && SITTER_SVCS.includes(o.svc) ? 'sitter' : null);

/** The offer shown as a card in this chat, or null */
export function chatOfferOf(d, conv) {
  const list = d.acceptOffer ? d.offersAll : d.myOffers;
  const o = conv?.offerId && list?.find((x) => x.id === conv.offerId);
  return kindOf(o) ? o : null;
}

export default function ChatOffer({ conv }) {
  const f = useFmt();
  const d = useDash();
  const { t } = f;
  const [asking, setAsking] = useState(false);
  const o = chatOfferOf(d, conv);
  if (!o) return null;
  const kind = kindOf(o);
  const owner = !!d.acceptOffer;
  const p = proById(o.pro.id);
  // wording per provider: `co.<key>` (salon), `co.<key>T` (trainer), `co.<key>S` (sitter)
  const T = (k, v) => t(`co.${k}${{ salon: '', trainer: 'T', sitter: 'S' }[kind]}`, v);
  const dur = (n) => (n < 60 ? t('gr.min', { n }) : n % 60 ? t('co.hm', { h: Math.floor(n / 60), m: n % 60 }) : t('co.h', { h: n / 60 }));
  const weekday = (iso) => new Intl.DateTimeFormat(f.locale, { weekday: 'short' }).format(new Date(iso + 'T12:00'));
  const dayLabel = (iso) => `${weekday(iso)}, ${f.shortDate(iso)}`;
  const amount = offerEur(o);
  const atHome = o.where === 'owner' || o.where === 'home'; // offers carry the job's place: 'owner' (at the owner's) | 'sitter'

  const state = o.status === 'accepted' ? 'ok'
    : o.status === 'pending' ? 'open'
    : o.status === 'declined' ? (o.chosenOther ? 'other' : 'declined')
    : o.status === 'refused' ? 'withdrawn' : o.status === 'cancelled' ? 'cancelled' : 'closed';
  const stText = {
    ok: owner ? t('co.booked') : t('co.ownerOk'),
    declined: owner ? t('co.declined') : t('co.declinedPro'),
    other: t('co.other'), withdrawn: T('withdrawn'),
    // who cancelled: the owner (their request) or the provider (the booking, money back to the owner)
    cancelled: o.cancelledBy === 'pro' ? (owner ? t('co.cancelledByPro', { name: o.pro.name }) : t('co.cancelledByMe'))
      : o.cancelledFrom === 'accepted' ? (owner ? t('co.cancelledMine') : t('co.cancelledByOwner')) : t('co.cancelled'),
  }[state];
  const withSlots = o.status === 'pending' && o.slots?.length > 0;
  const pick = pickOf(o);

  /* ---------- the facts: [icon, label, value, extra] per row ---------- */
  const rows = [];
  let priceSub = null;
  if (kind === 'sitter') {
    const days = Math.max(1, dayDiff(o.from, o.to || o.from) + 1);
    // where: at the owner's home, or (boarding) at the sitter's — only the area and the distance until it is booked
    if (atHome) rows.push(['map-pin', t('co.addr'), owner ? (o.svc === 'walking' ? t('co.walkHome') : t('co.homeS')) : t('co.proHome')]);
    else if (!owner) rows.push(['map-pin', t('co.addr'), t('co.proMine')]);
    else if (state === 'ok') rows.push(['map-pin', t('co.addr'), p?.address || '—']);
    else {
      const mine = profileGeo(d.profile || {});
      const km = p?.geo && mine ? Math.max(0.1, Math.round(distKm(mine, p.geo) * 10) / 10) : null;
      const area = p?.area || p?.city || '—';
      rows.push(['map-pin', t('co.addr'), km != null ? t('co.area', { area, km: f.num ? f.num(km) : km }) : area,
        <small key="h" className="chat-offer__sub"><Icon name="lock" size="xs" /> {t('co.hidden')}</small>]);
    }
    if (o.svc === 'boarding') {
      const [t1, t2] = String(o.time || '').split(/[–-]/).map((s) => s.trim().slice(0, 5));
      const nights = Math.max(1, dayDiff(o.from, o.to || o.from));
      rows.push(['bed-double', t('co.what'), t('co.whatBoard')]);
      rows.push(['calendar', t('co.when'), <>{t('co.dropoff', { when: `${dayLabel(o.from)}${t1 ? ', ' + t1 : ''}` })}<br />{t('co.pickup', { when: `${dayLabel(o.to || o.from)}${t2 ? ', ' + t2 : ''}` })}</>]);
      priceSub = `${t('co.nNights', { n: nights })} · ${t('co.each', { price: f.money2(Math.round((amount / nights) * 100) / 100) })}`;
    } else {
      // walks / visits: every day at the same times ("08:00–09:00, 18:00–19:00")
      const times = String(o.time || '').split(',').map((s) => s.trim()).filter(Boolean);
      const len = times[0] ? toMin(times[0].split(/[–-]/)[1] || '') - toMin(times[0]) : 0;
      const walking = o.svc === 'walking';
      rows.push([walking ? 'footprints' : 'home', t('co.what'), len > 0 ? t(walking ? 'co.whatWalk' : 'co.whatVisit', { d: dur(len) }) : f.svcName(o.svc),
        times.length > 0 && <small key="d" className="chat-offer__sub">{t('co.perDay', { times: times.join(', ') })}</small>]);
      rows.push(['calendar', t('co.when'), `${days > 1 ? f.dateRange(o.from, o.to) : dayLabel(o.from)}${days > 1 ? ' · ' + t('co.daysN', { n: days }) : ''}`]);
      const n = Math.max(1, times.length) * days;
      priceSub = `${t(walking ? 'co.nWalks' : 'co.nVisits', { n })} · ${t('co.each', { price: f.money2(Math.round((amount / n) * 100) / 100) })}`;
    }
  } else {
    const trainer = kind === 'trainer';
    // the services asked for, with their length from the salon's price list; a trainer: one private lesson
    const menu = p?.listing?.menu || [];
    const svcs = trainer
      ? (o.plan?.sessions?.length ? o.plan.sessions.map((x, i) => ({ k: 'p' + i, name: `${i + 1}. ${x.topic}`, min: x.min || 0 }))
        : [{ k: 'lesson', name: t('co.lesson'), min: p?.offers?.training?.lessonMin || 60 }])
      : (o.services || []).map((k) => { const m = menu.find((x) => x.k === k); return { k, name: m?.name || o.svcNames?.[k] || t('gr.svc.' + k), min: m?.min || 0 }; });
    const mins = svcs.reduce((s, x) => s + x.min, 0);
    rows.push(['map-pin', t('co.addr'), atHome ? T('home') : trainer ? (p?.address ? t('co.placeT', { addr: p.address }) : '—') : p?.address || '—']);
    if (trainer && o.plan?.sessions?.length) {
      const n = o.plan.sessions.length;
      rows.push(['notebook-pen', t('co.course'), <b key="c">{o.plan.title || t('co.course')}</b>]);
      priceSub = `${t('ask.perCourse', { n })} · ${t('co.each', { price: f.money2(Math.round((amount / n) * 100) / 100) })}`;
    }
    if (svcs.length) {
      rows.push([trainer ? 'graduation-cap' : 'scissors', trainer ? (o.plan?.sessions?.length ? t('co.plan') : t('co.what')) : t('co.svcs'), (
        <ul className="chat-offer__svcs">
          {svcs.map((x) => <li key={x.k}><span>{x.name}</span>{x.min > 0 && <small>{t('gr.min', { n: x.min })}</small>}</li>)}
        </ul>
      ), svcs.length > 1 && mins > 0 && !o.plan && <small key="tot" className="chat-offer__total"><Icon name="timer" size="xs" /> {t('co.total', { d: dur(mins) })}</small>]);
    }
    if (o.size) rows.push(['ruler', t('co.sizeL'), t('gr.size.' + o.size)]);
    // when: the requested time + the length; a trainer's request over several days: as asked; proposed times: below
    const range = trainer && o.to && o.to !== o.from;
    const span = offerSpan(o);
    rows.push(['calendar', t('co.when'), o.askPick && !pick ? <span className="chat-offer__soft">{t(owner ? 'slot.calOwner' : 'pt.st.open')}</span> : withSlots && !pick ? <span className="chat-offer__soft">{t('co.pickBelow')}</span>
      : trainer && o.plan?.first && !pick ? t('co.firstOn', { when: `${dayLabel(String(o.plan.first).slice(0, 10))}, ${new Date(o.plan.first).toTimeString().slice(0, 5)}` })
      : range ? `${f.dateRange(o.from, o.to)}${o.time ? `, ${o.time}` : ''}` : `${dayLabel(o.from)}${span ? ', ' + span : ''}`]);
  }

  // booked with a sitter: what they need before they come
  const access = String(d.profile?.access || '').trim();
  const after = owner && kind === 'sitter' && state === 'ok' && (atHome || (CHECKLIST_SVCS.includes(o.svc) && o.reqId != null));
  const icon = { salon: 'scissors', trainer: 'graduation-cap', sitter: 'paw-print' }[kind];

  return (
    <div className={`chat-offer chat-offer--${state} rqa-k-${o.svc || { salon: 'grooming', trainer: 'training' }[kind] || 'other'}`}>
      <p className="chat-offer__h"><Icon name={icon} size="xs" /> {owner ? T('tOwner') : t('co.tPro')}</p>

      {owner && (
        <button type="button" className="chat-offer__who" onClick={() => d.openProfile({ slug: p?.slug, convId: conv.id })} disabled={!p?.slug}>
          <img src={p?.img || o.pro.img} alt="" />
          <span>
            <b>{p?.name || o.pro.name}{kind === 'sitter' && p?.verified && <Icon name="badge-check" size="xs" className="chat-offer__ver" />}</b>
            <small>{[p?.reviews ? `★ ${f.rating(p.rating)}` : null, kind === 'sitter' && p?.verified ? t('co.verified') : null, T('profile')].filter(Boolean).join(' · ')}</small>
          </span>
          <Icon name="chevron-right" size="sm" />
        </button>
      )}

      <dl className="chat-offer__facts">
        {rows.map(([ic, label, value, extra]) => (
          <div key={label}>
            <dt><Icon name={ic} size="xs" /> {label}</dt>
            <dd>{value}{extra}</dd>
          </div>
        ))}
      </dl>

      <div className="chat-offer__price">
        <span>{T('price')}{priceSub && <small>{priceSub}</small>}</span>
        <b>{f.money2(amount)}</b>
      </div>

      {state !== 'open' ? (
        <p className={`chat-offer__st${state === 'ok' ? ' is-ok' : ''}`}><Icon name={state === 'ok' ? 'check-check' : 'x-circle'} size="xs" /> {stText}</p>
      ) : !owner ? (
        <p className="chat-offer__st"><Icon name="hourglass" size="xs" /> {pick ? t('dash.st.picked') : t('co.waitOwner')}</p>
      ) : pick ? (
        <p className="chat-offer__st"><Icon name="hourglass" size="xs" /> {t('dash.st.picked')}</p>
      ) : withSlots ? (
        <p className="chat-offer__note"><Icon name="lock" size="xs" /> {t('co.payNote')}</p>
      ) : asking ? (
        <div className="chat-offer__acts">
          <span className="chat-offer__ask">{t('co.sure')}</span>
          <button type="button" className="btn btn--line btn--xs" onClick={() => setAsking(false)}>{t('co.no')}</button>
          <button type="button" className="btn btn--danger btn--xs" onClick={() => { setAsking(false); d.declineOffer(o); }}>{t('co.yes')}</button>
        </div>
      ) : (
        <>
          <div className="chat-offer__acts">
            <button type="button" className="btn btn--line btn--sm" onClick={() => setAsking(true)}>{t('co.decline')}</button>
            {o.askPick ? (
              // the salon sent its calendar: the time is chosen there first, then confirm & pay
              <button type="button" className="btn btn--primary btn--sm chat-offer__go" onClick={() => d.openModal({ pickTime: o.id })}>
                <Icon name="calendar-days" size="sm" /> {t('slot.pickBtn')}
              </button>
            ) : (
              <button type="button" className="btn btn--primary btn--sm chat-offer__go" onClick={() => d.openModal({ payConfirm: o.id })}>
                <Icon name="check" size="sm" /> {t('co.confirm', { amount: f.money2(amount) })}
              </button>
            )}
          </div>
          <p className="chat-offer__note"><Icon name="lock" size="xs" /> {t('co.payNote')}</p>
        </>
      )}

      {after && (
        <div className="chat-offer__after">
          <p className="dash-label">{t('co.afterT')}</p>
          {atHome && (
            <div className={`chat-offer__todo${access ? ' is-done' : ''}`}>
              <Icon name={access ? 'check' : 'key-round'} size="xs" />
              <span>{access ? t('co.accessOk') : t('co.access')}</span>
              {!access && <button type="button" className="btn btn--soft btn--xs" onClick={() => d.go('profile')}>{t('co.accessBtn')}</button>}
            </div>
          )}
          {CHECKLIST_SVCS.includes(o.svc) && o.reqId != null && (
            <button type="button" className="btn btn--line btn--xs chat-offer__cl" onClick={() => d.openChecklist(o.reqId)}><Icon name="clipboard-list" size="xs" /> {t('co.clBtn')}</button>
          )}
        </div>
      )}
    </div>
  );
}
