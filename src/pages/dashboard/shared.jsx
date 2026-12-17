/* Dashboard context, formatting helpers and small shared components. */
import { createContext, useContext, useMemo, useState } from 'react';
import { itemsOn } from './ChecklistEditor.jsx';
import { useI18n } from '../../i18n/I18nProvider.jsx';
import Icon from '../../components/Icon.jsx';
import GroomDetails from '../../components/GroomDetails.jsx';
import { confirmLeft } from '../../lib/payments.js';
import { hoursLeft } from '../../lib/invites.js';
import { offerEur } from '../../lib/market.js';
import { ageOf, birthFromAge, money, money2, num, toDate, ymd, speciesName } from '../../lib/utils.js';
import { CHECKLIST_SVCS, SERVICES, SPECIES, STATUS } from './data.js';

export const DashContext = createContext(null);

/* Who does the job: a demo sitter, or the provider whose marketplace offer was accepted */
export const sitterOf = (r) => (r?.pro ? { name: r.pro.name, img: r.pro.img, rating: r.pro.rating } : null);
export const useDash = () => useContext(DashContext);
/* A text about who does the job: a salon / trainer has its own wording (`key.groomer`, `key.trainer`), else the sitter one */
export const proKey = (key, r) => {
  const role = r?.pro?.role || r?.invitePro?.role || (r?.svc === 'grooming' ? 'groomer' : r?.svc === 'training' ? 'trainer' : null);
  return ['groomer', 'trainer'].includes(role) ? `${key}.${role}` : key;
};

/* Request texts that depend on who does the job (groomer, trainer, vet clinic, pet-taxi driver; sitters by default):
   'dash.req.<prefix>.<key>' when it exists, else 'dash.req.<key>' */
const SVC_PREFIX = { grooming: 'groom', training: 'train', vetVisit: 'vet', taxi: 'taxi' };
export const reqT = (t, svc, key, vars) => {
  const k = SVC_PREFIX[svc] && `dash.req.${SVC_PREFIX[svc]}.${key}`;
  const v = k && t(k, vars);
  return v && v !== k ? v : t('dash.req.' + key, vars);
};

/* Locale-aware formatters bound to the current language */
export function useFmt() {
  const { t, locale, currency } = useI18n();
  return useMemo(() => {
    const TODAY = ymd(new Date());
    const shortDate = (iso) => new Intl.DateTimeFormat(locale, { month: 'short', day: 'numeric' }).format(toDate(iso));
    const relDay = (iso) => {
      const diff = Math.round((toDate(iso) - toDate(TODAY)) / 864e5);
      if (diff === 0) return t('dash.today');
      if (diff === -1) return t('dash.yesterday');
      return new Intl.DateTimeFormat(locale, { weekday: 'short' }).format(toDate(iso));
    };
    // a PetPals service (walking, grooming …), else a salon's own service from a groomer booking / review
    // ('fullGroom', 'nails' …); never throws on a key it doesn't know (it used to crash the provider profile)
    const svcName = (k) => {
      if (SERVICES[k]) return t(SERVICES[k].key);
      const gr = t('gr.svc.' + k);
      return gr !== 'gr.svc.' + k ? gr : String(k ?? '');
    };
    /* Request budget (EUR) + unit → "up to €40/day"; null amount = negotiable */
    const budget = (amount, kind = 'day') => {
      if (kind === 'price') return t('jobs.byPrice'); // grooming / training / vet: the provider's price list
      if (amount == null) return t('dash.req.negotiable');
      const p = money(locale, amount);
      return t('dash.req.upTo', { p: kind === 'day' ? t('jobs.day', { p }) : kind === 'total' ? t('jobs.total', { p }) : t('price.' + kind, { p }) });
    };
    /* A pet's age, counted from its birth date: "3 г." · under a year "7 мес." · a newborn "< 1 мес." */
    const petAge = (p) => {
      const a = ageOf(p?.birth || (p?.age != null && p.age !== '' ? birthFromAge(p.age) : null));
      if (!a) return null;
      if (a.years >= 1) return t('dash.years', { n: num(locale, a.years) });
      return a.months >= 1 ? t('dash.months', { n: a.months }) : t('dash.monthsLess');
    };
    return {
      t, locale, currency, TODAY, shortDate, relDay, svcName, budget,
      money: (n) => money(locale, n),
      money2: (n) => money2(locale, n),
      num: (n) => num(locale, n),
      rating: (n) => (n == null ? t('dash.pro.newRating') : num(locale, n)), // new accounts have no rating yet
      longDate: (iso) => new Intl.DateTimeFormat(locale, { year: 'numeric', month: 'short', day: 'numeric' }).format(toDate(iso)),
      dateRange: (from, to) => (from === to ? shortDate(from) : `${shortDate(from)} – ${shortDate(to)}`),
      statusLabel: (r) => (r.status === 'offers' ? t('dash.st.offers', { n: r.offers })
        : r.status === 'inviteDeclined' && r.inviteResult === 'expired' ? t('dash.st.inviteExpired') : t('dash.st.' + r.status)),
      petAge,
      petLine: (p) => [p.breed || speciesName(t, p), petAge(p), p.weight != null ? t('dash.kg', { n: num(locale, p.weight) }) : null].filter(Boolean).join(' · '),
      priceLabel: (p) => t('price.' + p.kind, { p: money(locale, p.amount) }),
    };
  }, [t, locale, currency]);
}

export function Stars({ n, className = '' }) {
  const { t } = useI18n();
  return (
    <span className={`dash-stars ${className}`.trim()} role="img" aria-label={t('dash.rev.stars', { n })}>
      {[1, 2, 3, 4, 5].map((i) => <Icon key={i} name="star" className={i <= n ? 'is-on' : ''} />)}
    </span>
  );
}

export function StatusPill({ r }) {
  const f = useFmt();
  return <span className={`pill ${STATUS[r.status]}`}><span className="pill__dot" />{f.statusLabel(r)}</span>;
}

/* Request card used on the overview (compact) and in the Requests view */
export function ReqCard({ r, compact }) {
  const f = useFmt();
  const { pets, marketOffer, openModal, go, openCancel, openReview, openOffers, checklistOf, openChecklist, confirmDone, openDispute, openConv, publishInvited, replyOf, withdrawDispute, visitLog } = useDash();
  const [withdrawAsk, setWithdrawAsk] = useState(false); // "Withdraw the complaint?" — asked once more, money moves
  const pet = pets.find((p) => p.name === r.pet);
  const invite = r.status === 'invited' || r.status === 'inviteDeclined';
  const sitter = invite ? null : sitterOf(r);
  const inviteOffer = invite && r.offerId ? marketOffer?.(r.offerId) : null; // a direct offer: its price is on the offer, the request may have no budget
  // Daily checklist for the sitter (published boarding / sitting requests that are still running)
  const cl = r.shared ? checklistOf(r.id) : null;
  const clEditable = r.shared && CHECKLIST_SVCS.includes(r.svc) && ['invited', 'searching', 'offers', 'confirmed'].includes(r.status);
  const inStay = r.from <= f.TODAY && f.TODAY <= r.to;
  const clToday = cl ? itemsOn(cl.items, f.TODAY) : [];
  const clDone = clToday.filter((it) => cl.done?.[f.TODAY]?.[it.id]).length;
  const cancelBtn = (
    <button type="button" className="btn btn--ghost-danger btn--xs" onClick={() => openCancel(r.id)}>
      <Icon name="x-circle" size="xs" /> {f.t('dash.cancel.btn')}
    </button>
  );
  const clBtn = clEditable && (
    <button type="button" className="btn btn--xs rq-act rq-act--cl" onClick={() => openChecklist(r.id)}>
      <Icon name="clipboard-check" size="xs" /> {f.t(cl ? 'dash.cl.open' : 'dash.cl.addBtn')}
    </button>
  );

  const chatBtn = r.offerId && (
    <button type="button" className="btn btn--xs rq-act rq-act--chat" onClick={() => { go('messages'); openConv('m-' + r.offerId); }}>
      <Icon name="message-circle" size="xs" /> {f.t('dash.inv.chat')}
    </button>
  );

  let actions;
  switch (r.status) {
    case 'invited': {
      // a direct job offer: waiting for the chosen provider — or it asked me to choose another time (its calendar)
      const inv = r.offerId ? marketOffer?.(r.offerId) : null;
      const ask = inv?.status === 'invited' && inv.askPick;
      actions = <>{ask && <button type="button" className="btn btn--primary btn--xs" onClick={() => openModal({ pickTime: inv.id })}><Icon name="calendar-days" size="xs" /> {f.t(inv.pick ? 'pt.change' : 'pt.btn')}</button>}{chatBtn}{clBtn}{cancelBtn}</>;
      break;
    }
    case 'inviteDeclined':
      // they said no (or didn't answer): publish the same request for everyone
      actions = (
        <>
          <button type="button" className="btn btn--primary btn--xs" onClick={() => publishInvited(r)}><Icon name="megaphone" size="xs" /> {f.t('dash.inv.publish')}</button>
          {cancelBtn}
        </>
      );
      break;
    case 'offers':
      // Published requests: offers from real providers (accept / decline in a dialog); demo ones: the chats
      actions = <><button type="button" className="btn btn--primary btn--xs" onClick={() => (r.shared ? openOffers(r.id) : go('messages'))}>{f.t('dash.viewOffers')}</button>{clBtn}{cancelBtn}</>;
      break;
    case 'searching':
      actions = <>{r.shared && <button type="button" className="btn btn--xs rq-act rq-act--offers" onClick={() => openOffers(r.id)}>{f.t('dash.viewOffers')}</button>}{clBtn}{cancelBtn}</>;
      break;
    case 'picked':
      // I picked one of the salon's times (money frozen): the salon confirms it; cancelling gives everything back
      actions = <>{chatBtn}{cancelBtn}</>;
      break;
    case 'confirmed': {
      // the sitter confirmed the pet has arrived: the stay is running, it can't be cancelled any more
      const inAt = r.offerId ? marketOffer?.(r.offerId)?.checkedInAt : null;
      actions = inAt
        ? <><span className="dash-inlock"><Icon name="lock" size="xs" /> {f.t('dash.inLock', { pet: r.pet, date: f.shortDate(new Date(inAt).toISOString().slice(0, 10)) })}</span>{chatBtn}{clBtn}</>
        : <>{clBtn}{cancelBtn}</>;
      break;
    }
    case 'awaiting':
      // the provider says the job is done: pay them, or report a problem
      actions = (
        <>
          <button type="button" className="btn btn--primary btn--xs" onClick={() => confirmDone(r)}><Icon name="check" size="xs" /> {f.t('dash.pay.confirm')}</button>
          <button type="button" className="btn btn--xs rq-act rq-act--warn" onClick={() => openDispute(r.id)}><Icon name="alert-triangle" size="xs" /> {f.t('dash.pay.problem')}</button>
        </>
      );
      break;
    case 'disputed':
      // the sitter answers by giving money back; if it got sorted out, I can withdraw the complaint (they get it all)
      actions = withdrawAsk ? (
        <span className="dash-confirm-inline">
          <span>{f.t('dsp.withdrawQ', { name: r.pro?.name || '' })}</span>
          <button type="button" className="btn btn--primary btn--xs" onClick={() => { setWithdrawAsk(false); withdrawDispute(r); }}>{f.t('dsp.withdrawYes')}</button>
          <button type="button" className="link-btn" style={{ fontSize: '.75rem' }} onClick={() => setWithdrawAsk(false)}>{f.t('dash.cancel')}</button>
        </span>
      ) : (
        <>
          <span className="dash-myreview">{f.t('dsp.waiting', { name: r.pro?.name || '' })}</span>
          {chatBtn}
          <button type="button" className="link-btn" style={{ fontSize: '.75rem' }} onClick={() => setWithdrawAsk(true)}>{f.t('dsp.withdraw')}</button>
        </>
      );
      break;
    case 'completed':
      actions = r.review
        ? <span className="dash-myreview"><Stars n={r.review.rating} /> {f.t('dash.rev.yours')}</span>
        : <button type="button" className="btn btn--primary btn--xs" onClick={() => openReview(r.id)}><Icon name="star" size="xs" /> {f.t('dash.rev.leave')}</button>;
      break;
    case 'expired':
      // nobody was chosen before the start — publish a new request with other dates
      actions = <span className="dash-myreview">{f.t('dash.req.expiredNote')}</span>;
      break;
    default:
      actions = <span className="dash-myreview">{r.refund ? f.t('dash.refunded', { amount: f.money2(r.refund) }) : f.t('dash.noRefund')}</span>;
  }

  return (
    <article className={`card card--line card--hover dash-req${compact ? ' dash-req--compact' : ''}${r.status === 'cancelled' ? ' dash-req--muted' : ''}`}>
      <span className="tile tile--accent"><Icon name={SERVICES[r.svc].icon} /></span>
      <div className="dash-req__body">
        <div className="dash-req__title"><h3>{f.svcName(r.svc)}</h3><span className="muted" style={{ fontSize: '.875rem' }}>· {r.pet} {pet ? SPECIES[pet.species] : ''}</span></div>
        <p className="dash-req__meta">
          <span data-l={f.t('rqa.l.dates')}><Icon name="calendar" size="xs" />{f.dateRange(r.from, r.to)}</span>
          <span data-l={f.t('rqa.l.time')}><Icon name="clock" size="xs" />{r.time || f.t('dash.req.groom.anyTime')}</span>
          {invite
            ? <span data-l={f.t('rqa.l.who')}><Icon name="hand-heart" size="xs" />{f.t('dash.inv.for', { name: r.invitePro?.name || '' })}</span>
            : sitter
            ? <span data-l={f.t('rqa.l.who')}><Icon name="user-round" size="xs" />{f.t(proKey('dash.withSitter', r), { name: sitter.name })}</span>
            : <span data-l={f.t('rqa.l.where')}><Icon name="map-pin" size="xs" />{reqT(f.t, r.svc, r.where === 'home' ? 'home' : 'sitter')}</span>}
          {!compact && (
            <span data-l={f.t(r.payment && ['held', 'done', 'disputed'].includes(r.payment.status) ? 'rqa.l.paid' : 'rqa.l.budget')}><Icon name={r.payment && ['held', 'done', 'disputed'].includes(r.payment.status) ? 'lock' : 'wallet'} size="xs" />
              {r.payment && ['held', 'done', 'disputed'].includes(r.payment.status)
                ? f.t('dash.pay.heldAmt', { amount: f.money2(r.payment.amount) })
                : r.price ? f.money2(r.price) : offerEur(inviteOffer) ? f.money2(offerEur(inviteOffer)) : f.budget(r.budget, r.budgetKind)}
            </span>
          )}
          {r.discount > 0 && (
            <span className="dash-req__cl is-done" data-l={f.t('rqa.l.discount')}><Icon name="sparkles" size="xs" />{f.t('dash.inv.discountGot', { amount: f.money2(r.discount) })}</span>
          )}
          {r.status === 'invited' && r.expiresAt && (
            <span className="dash-req__cl" data-l={f.t('rqa.l.left')}><Icon name="hourglass" size="xs" />{f.t('dash.inv.left', { h: hoursLeft(r) })}</span>
          )}
          {r.status === 'awaiting' && r.payment && (
            <span className="dash-req__cl" data-l={f.t('rqa.l.auto')}><Icon name="hourglass" size="xs" />{f.t('dash.pay.autoIn', { h: confirmLeft(r.payment) })}</span>
          )}
          {cl && clEditable && (
            <span data-l={f.t('rqa.l.cl')} className={r.status === 'confirmed' && inStay && clDone === clToday.length ? 'dash-req__cl is-done' : 'dash-req__cl'}>
              <Icon name="clipboard-check" size="xs" />
              {r.status === 'confirmed' && inStay ? f.t('dash.cl.today', { done: clDone, n: clToday.length }) : <><span className="dash-req__cl-full">{f.t('dash.cl.count', { n: cl.items.length })}</span><span className="dash-req__cl-short">{f.t('dash.cl.points', { n: cl.items.length })}</span></>}
            </span>
          )}
        </p>
        {!compact && <GroomDetails services={r.services} size={r.size} flags={r.flags} names={r.svcNames} compact />}
        {!compact && r.review?.text && <p className="dash-req__note"><q>{r.review.text}</q></p>}
        {!compact && r.review && r.offerId && replyOf?.(r.offerId) && (
          <p className="dash-req__note dash-req__reply"><b>{f.t('dash.rev.proReply', { name: sitterOf(r)?.name || '' })}:</b> {replyOf(r.offerId)}</p>
        )}
        {/* when the sitter actually came: started / finished at (lib/visits.js), live while a visit is on */}
        {!compact && r.offerId && visitLog && (() => {
          const log = visitLog(r.offerId);
          if (!log.length) return null;
          const on = log.find((v) => !v.endedAt);
          const hm = (ts) => new Intl.DateTimeFormat(f.locale, { hour: '2-digit', minute: '2-digit' }).format(ts);
          const day = (ts) => new Intl.DateTimeFormat(f.locale, { day: 'numeric', month: 'short' }).format(ts);
          const multi = log.length > 1 || r.from !== r.to;
          return (
            <div className="dash-visits">
              {on && <p className="dash-visits__live"><i /> {f.t('vis.onNow', { name: sitterOf(r)?.name || '', time: hm(on.startedAt) })}</p>}
              <ul>
                {log.filter((v) => v.endedAt).map((v) => (
                  <li key={v.n}>
                    <Icon name="check" size="xs" />
                    <span>{multi ? `${f.t('vis.n', { n: v.n })} · ${day(v.startedAt)} · ` : ''}{hm(v.startedAt)}–{hm(v.endedAt)}</span>
                    <small>{f.t('vis.min', { n: Math.max(1, Math.round((v.endedAt - v.startedAt) / 60e3)) })}</small>
                  </li>
                ))}
              </ul>
            </div>
          );
        })()}
        {/* a dispute: my complaint while it's open, then how it was settled */}
        {!compact && r.payment?.dispute && (
          <p className="dash-req__note dash-req__note--cancel"><b>{f.t('dsp.yourComplaint')}:</b> <q>{r.payment.dispute.text}</q></p>
        )}
        {!compact && r.payment?.resolution && (
          <p className="dash-req__note dash-req__reply"><b>{f.t('dsp.resolved')}:</b> {r.payment.resolution.refund > 0
            ? f.t(r.payment.resolution.refund >= r.payment.amount ? 'dsp.resFull' : 'dsp.resPart', { amount: money2(f.locale, r.payment.resolution.refund) })
            : f.t('dsp.resNone')}</p>
        )}
        {!compact && r.status === 'inviteDeclined' && (
          <p className="dash-req__note">
            {r.inviteResult === 'expired' ? f.t('dash.inv.expiredNote', { name: r.invitePro?.name || '' })
              : r.declineReason ? f.t('dash.inv.declinedReason', { name: r.invitePro?.name || '', reason: f.t('pro.inv.r.' + r.declineReason) })
              : f.t('dash.inv.declinedNote', { name: r.invitePro?.name || '' })}
            {r.declineNote && <> <q>{r.declineNote}</q></>}
          </p>
        )}
        {!compact && r.status === 'cancelled' && r.reason && <p className="dash-req__note">{f.t('dash.cr.' + r.reason)}</p>}
        {r.proCancel && ['searching', 'offers', 'expired'].includes(r.status) && (
          <p className="dash-req__note dash-req__note--cancel">
            <Icon name="calendar-x" size="xs" /> {f.t('dash.pc.note', { name: r.proCancel.pro.name, reason: f.t('pro.bc.r.' + r.proCancel.reason) })}
            {!compact && r.proCancel.note && <> <q>{r.proCancel.note}</q></>}
            {' '}{f.t('dash.pc.money')}
          </p>
        )}
      </div>
      <div className="dash-req__side">
        <StatusPill r={r} />
        <div className="dash-req__actions">{actions}</div>
      </div>
    </article>
  );
}

/* Single / multi choice chip groups */
export function ChipGroup({ options, value, onChange, multi = false, id }) {
  const isOn = (v) => (multi ? value.includes(v) : value === v);
  const toggle = (v) => {
    if (!multi) onChange(v);
    else onChange(value.includes(v) ? value.filter((x) => x !== v) : [...value, v]);
  };
  return (
    <div className="dash-chips" id={id}>
      {options.map(({ v, label }) => (
        <button key={v} type="button" className="chip" aria-pressed={isOn(v)} onClick={() => toggle(v)}>{label}</button>
      ))}
    </div>
  );
}

/* Count badge that hides itself at zero */
export const Badge = ({ n, muted, amber }) => <span className={`dash-badge${muted ? ' dash-badge--muted' : ''}${amber ? ' dash-badge--amber' : ''}`} hidden={!n}>{n}</span>;
