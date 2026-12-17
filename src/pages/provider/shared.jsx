/* Provider dashboard helpers: time/job formatting and the open-requests feed shared with the home page. */
import { useMemo } from 'react';
import { useI18n } from '../../i18n/I18nProvider.jsx';
import Icon from '../../components/Icon.jsx';
import GroomDetails from '../../components/GroomDetails.jsx';
import JobChecklist from '../../components/JobChecklist.jsx';
import { reqT, useDash } from '../dashboard/shared.jsx';
import { initialsAvatar, ls, money, num, toDate, ymd } from '../../lib/utils.js';
import { jobOpen, offerStatusKey, readMarket } from '../../lib/market.js';
import { KIND, OWNERS } from './data.js';
import { routeUrl } from '../../lib/geo.js';

export const capFirst = (s) => s.charAt(0).toUpperCase() + s.slice(1);
export const hhmm =(d) => `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
export const sameDay = (a, b) => ymd(a) === ymd(b);
// someone typed in by hand (no account): their initials, never a stock photo of a stranger
const ownerFallback = (id) => { const [a = '', ...rest] = String(id || '').trim().split(/\s+/); return { name: id, img: initialsAvatar(a, rest.join(' ')) }; };
export const ownerOf = (id) => OWNERS[id] || ownerFallback(id);
export const kindOf = (svc) => KIND[svc] || 'sit';
/* Route to a booking in the phone's maps app: to the exact point when the request has one (lib/geo.js) */
export const mapsUrl = (address, geo) => routeUrl(address, geo);
export const daysBetween = (fromIso, toIso) => Math.round((new Date(toIso + 'T00:00') - new Date(fromIso + 'T00:00')) / 864e5);

/* Monday of the week containing d */
export function weekStart(d = new Date()) {
  const x = new Date(d); x.setHours(0, 0, 0, 0);
  x.setDate(x.getDate() - ((x.getDay() + 6) % 7));
  return x;
}

/**
 * Income for the cabinet's stats and the 8-week chart: the demo history (d.weekly / d.earnBase, zeros for new accounts)
 * + money earned this session on demo jobs (d.fresh) + real PetPals jobs from the escrow — transaction rows of
 * owners' requests ('m-<offerId>') that are already mine (pending = available, paid = paid out).
 * → { weeks: [{ start: Date, amount }] (this week last), week, prevWeek, month, total }
 */
export function earningsOf(d, n = 8) {
  const real = (d.transactions || []).filter(([, , owner, , st]) => String(owner).startsWith('m-') && ['pending', 'paid'].includes(st));
  const sum = (from, to) => real.filter(([date]) => { const x = toDate(date); return x >= from && x < to; }).reduce((s, r) => s + r[3], 0);
  const base = d.weekly?.length ? d.weekly : Array(n).fill(0);
  const thisWeek = weekStart();
  const weeks = base.map((v, i) => {
    const start = new Date(thisWeek); start.setDate(start.getDate() - (base.length - 1 - i) * 7);
    const end = new Date(start); end.setDate(end.getDate() + 7);
    return { start, amount: v + sum(start, end) + (i === base.length - 1 ? d.fresh || 0 : 0) };
  });
  const now = new Date();
  const monthStart = new Date(now.getFullYear(), now.getMonth(), 1);
  const far = new Date(8.64e15);
  return {
    weeks,
    week: weeks.at(-1).amount,
    prevWeek: weeks.at(-2)?.amount ?? 0,
    month: (d.earnBase?.month ?? 0) + (d.fresh || 0) + sum(monthStart, far),
    total: (d.earnBase?.total ?? 0) + (d.fresh || 0) + sum(new Date(0), far),
  };
}
export function nextFriday(d = new Date()) {
  const x = new Date(d); x.setHours(0, 0, 0, 0);
  x.setDate(x.getDate() + ((5 - x.getDay() + 7) % 7 || 7));
  return x;
}

/* ---------- Open requests (job board) ----------
   Requests that owners publish in their dashboard (localStorage 'petpals:openRequests'). */
/* Open requests of every owner ({ [ownerId]: [...] }, written by each owner's dashboard) as one list */
export const readOwnerJobs = () => { const v = ls.get('petpals:openRequests', {}); return (Array.isArray(v) ? v : Object.values(v || {}).flat()).filter((j) => jobOpen(j)); };

const JOB_SVC = {
  walking: 'chip.svc.walking', sitting: 'chip.svc.sitting', boarding: 'chip.svc.boarding', grooming: 'chip.svc.grooming',
  training: 'chip.svc.training', vetVisit: 'jobs.svc.vetVisit', taxi: 'jobs.svc.taxi',
};
export const SPECIES_EMOJI = { dog: '🐶', cat: '🐱', bird: '🐦', rabbit: '🐰', other: '🐾' };

export function useJobFmt() {
  const { t, locale } = useI18n();
  return useMemo(() => {
    const cap = (s) => s.charAt(0).toUpperCase() + s.slice(1);
    const jobDay = (iso) => {
      const diff = Math.round((new Date(iso + 'T00:00') - new Date(ymd(new Date()) + 'T00:00')) / 864e5);
      if (diff === 0 || diff === 1) return cap(new Intl.RelativeTimeFormat(locale, { numeric: 'auto' }).format(diff, 'day'));
      return new Intl.DateTimeFormat(locale, { weekday: 'short', day: 'numeric', month: 'short' }).format(new Date(iso + 'T00:00'));
    };
    return {
      title: (j) => t('jobs.for', { service: t(JOB_SVC[j.svc] || 'chip.svc.sitting'), pet: `${j.pet} ${SPECIES_EMOJI[j.species] || ''}`.trim() }),
      dates: (j) => (j.from === j.to ? jobDay(j.from) : `${jobDay(j.from)} – ${jobDay(j.to)}`),
      budget: (b) => {
        if (b?.kind === 'price') return t('jobs.byPrice'); // the owner asks for my price list
        if (b?.amount == null) return t('jobs.negotiable');
        const p = money(locale, b.amount);
        if (b.kind === 'day') return t('jobs.day', { p });
        if (b.kind === 'total') return t('jobs.total', { p });
        return t('price.' + b.kind, { p });
      },
      ago: (ts) => {
        const mins = Math.round((ts - Date.now()) / 60000);
        const rtf = new Intl.RelativeTimeFormat(locale, { numeric: 'auto' });
        if (Math.abs(mins) < 60) return rtf.format(Math.min(mins, -1), 'minute');
        if (Math.abs(mins) < 1440) return rtf.format(Math.round(mins / 60), 'hour');
        return rtf.format(Math.round(mins / 1440), 'day');
      },
      km: (n) => t('jobs.km', { km: num(locale, n, 1) }),
      rel: (date) => {
        const mins = Math.round((date - Date.now()) / 60000);
        const rtf = new Intl.RelativeTimeFormat(locale, { numeric: 'auto' });
        if (Math.abs(mins) < 60) return rtf.format(mins, 'minute');
        if (Math.abs(mins) < 48 * 60) return rtf.format(Math.round(mins / 60), 'hour');
        return rtf.format(Math.round(mins / 1440), 'day');
      },
    };
  }, [t, locale]);
}

/* How far open requests are shown (Requests → Nearby, Today): km, 0 = any distance */
export const RADII = [3, 5, 10, 25, 0];
/* Where the job happens, in the words of its trade: "At the salon" / "Home visit" for grooming, "At the trainer's" … (not "At the sitter's") */
export const placeOfJob = (t, j) => {
  if (j.svc === 'grooming') return reqT(t, j.svc, j.where === 'owner' ? 'home' : 'sitter');
  if (j.svc === 'training' && j.where !== 'owner') return reqT(t, j.svc, 'sitter');
  return t(j.where === 'owner' ? 'jobs.atOwner' : 'jobs.atSitter');
};
export const radiusOf = (d) => d.radius ?? d.settings?.radius ?? 0;
/** Open requests I haven't answered yet, within my distance (unknown distance = shown) */
export const nearJobs = (d) => { const r = radiusOf(d); return d.newJobs.filter((j) => !r || j.dist == null || j.dist <= r); };

/* Empty list: an icon, a line of text and, when there is somewhere to go, a button */
export function EmptyState({ icon = 'inbox', text, action, onAction }) {
  return (
    <div className="card card--line pro-emptybox">
      <span className="pro-emptybox__ico"><Icon name={icon} /></span>
      <p>{text}</p>
      {action && <button type="button" className="btn btn--soft btn--sm" onClick={onAction}>{action}</button>}
    </div>
  );
}

/* A request card with offer / decline / restore actions */
const OFFER_PILL = { pending: 'pill--accent', accepted: 'pill--primary', declined: 'pill--muted', cancelled: 'pill--red', refused: 'pill--muted' };

export function JobCard({ j, state, offer, onOffer, onDecline, onWithdraw, onRestore, onChat }) {
  const { t } = useI18n();
  const jf = useJobFmt();
  return (
    <article className={`pro-req${j.mine ? ' is-mine' : ''}`}>
      <div className="pro-req__pet"><img src={j.petImg} alt="" /><img className="ava" src={j.ownerImg} alt="" /></div>
      <div style={{ minWidth: 0 }}>
        <div className="pro-req__row">
          <div style={{ minWidth: 0 }}>
            <p className="pro-req__title">{jf.title(j)}</p>
            <p className="pro-meta">
              <span><Icon name="calendar" size="xs" />{jf.dates(j)} · {j.time || t('dash.req.groom.anyTime')}</span>
              {j.dist != null && <span><Icon name="map-pin" size="xs" />{jf.km(j.dist)}</span>}
              <span><Icon name="home" size="xs" />{placeOfJob(t, j)}</span>
            </p>
          </div>
          {/* «по прайсу» is not a sum: a quiet tag, so the big green number is kept for real budgets */}
          <p className={`pro-req__price${j.budget?.kind === 'price' ? ' is-list' : ''}`}>{j.budget?.kind === 'price' && <Icon name="clipboard-list" size="xs" />}{jf.budget(j.budget)}</p>
        </div>
        <GroomDetails services={j.services} size={j.size} flags={j.flags} names={j.svcNames} />
        {j.notes && <p className="pro-req__note">{j.notes}</p>}
        {offer?.status === 'refused' && offer.refuseReason && (
          <p className="pro-req__note pro-req__note--cancel"><b>{t('pro.refuse.yourReason')}:</b> {t('pro.inv.r.' + offer.refuseReason)}{offer.refuseNote ? <> — <q>{offer.refuseNote}</q></> : null}</p>
        )}
        {offer?.status === 'cancelled' && offer.cancelReason && (
          <p className="pro-req__note pro-req__note--cancel"><b>{t('pro.cancel.reason')}:</b> {t((offer.cancelledBy === 'pro' ? 'pro.bc.r.' : 'dash.cr.') + offer.cancelReason)}{offer.cancelNote ? <> — <q>{offer.cancelNote}</q></> : null}</p>
        )}
        <JobChecklist items={j.checklist} />
      </div>
      <div className="pro-req__actions">
        <span className="spacer">{j.owner} · {jf.ago(j.postedAt)} · {j.offers ? t('jobs.offers', { n: j.offers }) : t('jobs.offers0')}</span>
        {state === 'new' && (
          <>
            <button type="button" className="btn btn--ghost-danger btn--xs" onClick={() => onDecline(j.id)}><Icon name="x" size="xs" /> {t('pro.req.decline')}</button>
            <button type="button" className="btn btn--primary btn--xs" onClick={() => onOffer(j.id)}><Icon name="check" size="xs" /> {t('pro.req.confirm')}</button>
          </>
        )}
        {state === 'sent' && (
          <>
            <span className={`pill ${OFFER_PILL[offer?.status || 'pending']}`}><Icon name={offer?.status === 'accepted' ? 'check-check' : offer?.status === 'pending' || !offer ? 'check' : 'x'} size="xs" /> {t('pro.offer.' + (offer ? offerStatusKey(readMarket(), offer) : 'pending'))}</span>
            {offer && onChat && <button type="button" className="btn btn--soft btn--xs" onClick={() => onChat('m-' + offer.id)}><Icon name="message-circle" size="xs" /> {t('jobs.message')}</button>}
            {offer?.status === 'pending' && onWithdraw && <button type="button" className="btn btn--ghost-danger btn--xs" onClick={() => onWithdraw(j.id)}><Icon name="x" size="xs" /> {t('pro.req.withdraw')}</button>}
          </>
        )}
        {state === 'hidden' && offer?.status === 'refused' && <span className={`pill ${OFFER_PILL.refused}`}><Icon name="x" size="xs" /> {t(offer.refusedFrom === 'pending' ? 'pro.offer.withdrawn' : 'pro.offer.refused')}</span>}
        {state === 'hidden' && <button type="button" className="btn btn--soft btn--xs" onClick={() => onRestore(j.id)}><Icon name="rotate-ccw" size="xs" /> {t('pro.req.restore')}</button>}
      </div>
    </article>
  );
}

/* "Accepting orders" switch (sidebar, and the top of Today on mobile) */
export function AvailCard({ mobile }) {
  const { t } = useI18n();
  const d = useDash();
  return (
    <div className={`card card--line pro-avail${mobile ? ' pro-avail--mobile' : ''}`}>
      <div className="pro-avail__row">
        <b>{t('pro.avail.title')}</b>
        <button type="button" className="dash-switch" role="switch" aria-checked={d.available} aria-label={t('pro.avail.title')} onClick={d.toggleAvailable} />
      </div>
      <small>{d.available ? t('pro.avail.on', { km: d.settings.radius }) : t('pro.avail.off')}</small>
    </div>
  );
}

export function StarsRow({ n = 5 }) {
  return <span className="pro-starsrow" aria-label={`${n}/5`}>{[1, 2, 3, 4, 5].map((i) => <Icon key={i} name="star" style={i <= n ? undefined : { fill: 'none', opacity: .4 }} />)}</span>;
}
