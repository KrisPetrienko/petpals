/* Open requests from owners (job board on the home page).
   Requests owners publish in the dashboard are shared through localStorage ('petpals:openRequests').
   Taking a job requires a signed-in provider (lib/users.js; sign-up, log-in or the demo link in the gate dialog). */
import { requireReady } from './ReadyGate.jsx';
import { placeOfJob } from '../pages/provider/shared.jsx';
import { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useI18n } from '../i18n/I18nProvider.jsx';
import { useToast } from './Toast.jsx';
import Icon from './Icon.jsx';
import GroomDetails from './GroomDetails.jsx';
import JobChecklist from './JobChecklist.jsx';
import Modal from './Modal.jsx';
import { curSymbol, priceIn, flagError, ls, money, num, okPrice, toCur, toEur, ymd, speciesName } from '../lib/utils.js';
import { jobOpen, market, readMarket, sameProvider, useMarket } from '../lib/market.js';
import { ownerRating } from '../lib/reviews.js';
import { canTake, currentUser, HOME_OF, PRO_ROLES, proName, takerOf, userById, userKey } from '../lib/users.js';
import { readAccount } from '../lib/account.js';
import { distKm, profileGeo } from '../lib/geo.js';

/* service → [label key, icon, soft colour (the polaroid's tape and the service chip)] */
const JOB_SVC = {
  walking: ['chip.svc.walking', 'footprints', 'oklch(62% 0.16 147)'], sitting: ['chip.svc.sitting', 'home', 'oklch(0.8 0.09 300)'],
  boarding: ['chip.svc.boarding', 'bed-double', 'oklch(0.78 0.13 70)'], grooming: ['chip.svc.grooming', 'scissors', 'oklch(0.75 0.13 350)'],
  training: ['chip.svc.training', 'graduation-cap', 'oklch(0.8 0.11 175)'],
  vetVisit: ['jobs.svc.vetVisit', 'stethoscope', 'oklch(0.72 0.14 25)'], taxi: ['jobs.svc.taxi', 'car', 'oklch(0.82 0.13 90)'] };
const FILTERS = ['walking', 'sitting', 'boarding', 'grooming', 'training'];
const SPECIES_EMOJI = { dog: '🐶', cat: '🐱', bird: '🐦', rabbit: '🐰', other: '🐾' };
const SORTERS = {
  newest: (a, b) => b.postedAt - a.postedAt,
  closest: (a, b) => (a.dist ?? Infinity) - (b.dist ?? Infinity), // unknown distance last
  budget: (a, b) => (b.budget.amount ?? 0) - (a.budget.amount ?? 0), // negotiable last
};

/* requests per page: two rows of four on a wide screen; four on a phone (one column — keeps the page short) */
const pageSize = () => (typeof window !== 'undefined' && window.matchMedia('(max-width: 767px)').matches ? 4 : 8);
/* Every owner's open requests ({ [ownerId]: [...] }) as one list */
const readOwn = () => { const v = ls.get('petpals:openRequests', {}); return (Array.isArray(v) ? v : Object.values(v || {}).flat()).filter((j) => jobOpen(j)); };
/* The signed-in provider's marketplace identity (offers are signed with it), or null */
const myIdentity = () => {
  const u = currentUser();
  return u && PRO_ROLES.includes(u.role) ? { id: u.id, role: u.role, name: proName(u), img: readAccount(u.id).avatar || '', rating: u.card?.rating ?? null } : null;
};

/* from: { lat, lng } the distances are counted from for guests and owners (the home search place);
   a signed-in provider sees them from their own address (My profile) */
export default function JobBoard({ onCount, from = null }) {
  const { t, locale, currency } = useI18n();
  const toast = useToast();
  const [own, setOwn] = useState(readOwn);
  const mk = useMarket();
  // Offers are signed with the signed-in provider's account
  const me = myIdentity;
  const sent = mk.offers.filter((x) => me() && sameProvider(x.pro, me()) && !['cancelled', 'refused', 'void'].includes(x.status)).map((x) => x.jobId);
  const [svc, setSvc] = useState('all');
  const [sort, setSort] = useState('newest');
  /* Many requests over time: pages of PAGE. "Show more" adds the next page below (start stays), a page number jumps to
     that page alone (start = its first request). The pages on screen are highlighted. */
  const [PAGE, setPage] = useState(pageSize);
  useEffect(() => { const on = () => setPage(pageSize()); window.addEventListener('resize', on); return () => window.removeEventListener('resize', on); }, []);
  useEffect(() => { setShown(PAGE); setStart(0); }, [PAGE]);
  const [shown, setShown] = useState(PAGE);
  const [start, setStart] = useState(0);
  useEffect(() => { setShown(PAGE); setStart(0); }, [svc, sort]);
  const [pending, setPending] = useState(null); // { id, mode: 'msg' | 'take' }
  const [ownerOf, setOwnerOf] = useState(null); // the owner whose profile is open (photo / name click on a request)
  const [petOf, setPetOf] = useState(null); // the request whose pet profile is open (click on the pet photo)
  const [authGate, setAuthGate] = useState(false); // a guest clicked a pet / owner: profiles are for signed-in users
  const needAuth = (open) => (currentUser() ? open() : setAuthGate(true));
  const [gateOpen, setGateOpen] = useState(false);
  const [jobOpen, setJobOpen] = useState(false);
  // price = amount as typed, priceCur = the bar currency it was typed in (shown exactly again in that currency)
  const [form, setForm] = useState({ msg: '', price: '', priceCur: 'EUR', agree: false });
  const shownPrice = form.price === '' ? '' : String(priceIn(form.price, form.priceCur, currency));
  const [errors, setErrors] = useState({});
  const msgField = useRef(), priceField = useRef(), agreeRow = useRef();

  useEffect(() => {
    const onStorage = (e) => { if (e.key === 'petpals:openRequests') setOwn(readOwn()); };
    window.addEventListener('storage', onStorage);
    return () => window.removeEventListener('storage', onStorage);
  }, []);

  // Owner requests already carry their live offer count; demo ones add marketplace offers (same rule as the panels)
  // Owner requests are "yours" unless you're signed in as a provider (then you can make an offer on them)
  // Real requests of every owner; your own ones are marked (you can't respond to them)
  const myId = currentUser()?.id;
  const viewer = currentUser();
  const here = viewer && PRO_ROLES.includes(viewer.role) ? profileGeo(readAccount(viewer.id).profile) : from;
  const all = useMemo(() => own.map((j) => ({
    ...j, mine: !!myId && j.ownerId === myId, ownerReq: true,
    dist: j.geo && here ? distKm(here, j.geo) : null, // null = the request or the viewer isn't on the map yet
  })), [own, myId, here?.lat, here?.lng]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { onCount?.(all.length); }, [all.length, onCount]);
  // A signed-in provider sees "For me" first: requests they may take (their kind of work) within their working radius
  const meUser = currentUser();
  const isProUser = !!meUser && PRO_ROLES.includes(meUser.role);
  // sitters keep it in their listing settings, groomers / trainers on its own; 0 = any distance (cabinet → Requests)
  const radius = isProUser ? ls.get(`petpals:u:${meUser.id}:services`, null)?.radius ?? ls.get(`petpals:u:${meUser.id}:radius`, null) : null;
  const fits = (j) => canTake(meUser, j.svc) && (!radius || j.dist == null || j.dist <= radius);
  const [scope, setScope] = useState('mine');
  useEffect(() => { setShown(PAGE); setStart(0); }, [scope]); // another list → start from the first page again
  const forMe = useMemo(() => (isProUser ? all.filter(fits) : all), [all, isProUser, radius]); // eslint-disable-line react-hooks/exhaustive-deps
  const base = isProUser && scope === 'mine' ? forMe : all;
  const list = useMemo(() => base.filter((j) => svc === 'all' || j.svc === svc).sort(SORTERS[sort]), [base, svc, sort]);
  const job = pending && all.find((j) => j.id === pending.id);

  const cap = (s) => s.charAt(0).toUpperCase() + s.slice(1);
  function jobDay(iso) {
    const diff = Math.round((new Date(iso + 'T00:00') - new Date(ymd(new Date()) + 'T00:00')) / 864e5);
    if (diff === 0 || diff === 1) return cap(new Intl.RelativeTimeFormat(locale, { numeric: 'auto' }).format(diff, 'day'));
    return new Intl.DateTimeFormat(locale, { weekday: 'short', day: 'numeric', month: 'short' }).format(new Date(iso + 'T00:00'));
  }
  const jobDates = (j) => (j.from === j.to ? jobDay(j.from) : `${jobDay(j.from)} – ${jobDay(j.to)}`);
  function postedAgo(ts) {
    const mins = Math.round((ts - Date.now()) / 60000);
    const rtf = new Intl.RelativeTimeFormat(locale, { numeric: 'auto' });
    if (Math.abs(mins) < 60) return rtf.format(Math.min(mins, -1), 'minute');
    if (Math.abs(mins) < 1440) return rtf.format(Math.round(mins / 60), 'hour');
    return rtf.format(Math.round(mins / 1440), 'day');
  }
  function jobBudget(b) {
    if (b?.kind === 'price') return t('jobs.byPrice'); // grooming / training / vet: the provider's price list
    if (b?.amount == null) return t('jobs.negotiable');
    const p = money(locale, b.amount);
    if (b.kind === 'day') return t('jobs.day', { p });
    if (b.kind === 'total') return t('jobs.total', { p });
    return t('price.' + b.kind, { p });
  }
  const jobTitle = (j) => t('jobs.for', { service: t(JOB_SVC[j.svc][0]), pet: `${j.pet} ${SPECIES_EMOJI[j.species] || ''}`.trim() });

  const navigate = useNavigate();
  const isSitter = () => PRO_ROLES.includes(currentUser()?.role);
  function openJob(id, mode) {
    const j = all.find((x) => x.id === id);
    if (!j) return;
    setPending({ id, mode });
    if (!isSitter()) { setGateOpen(true); return; }
    if (!requireReady()) { setPending(null); return; }
    // a salon / a trainer answers in their cabinet: the offer there has the time picker (the salon's free times,
    // the trainer's course plan) — a quick offer from here would book "no time" and break their calendar
    const u = currentUser();
    if (mode === 'take' && ['groomer', 'trainer'].includes(u.role) && canTake(u, j.svc)) {
      ls.set('petpals:openOffer', j.id);
      setPending(null);
      navigate(HOME_OF[u.role] + '/requests');
      return;
    }
    // The amount you want to receive, typed in the top-bar currency
    setForm({ msg: t('jobs.template', { name: j.owner.split(' ')[0], pet: j.pet }), price: j.budget.amount == null ? '' : String(toCur(j.budget.amount)), priceCur: currency, agree: false });
    setErrors({});
    setJobOpen(true);
  }

  function onSubmit(e) {
    e.preventDefault();
    if (!job) return;
    const take = pending.mode === 'take';
    const errs = {
      msg: !form.msg.trim(),
      price: take && !okPrice(form.price, form.priceCur),
      agree: take && !form.agree };
    setErrors(errs);
    if (errs.msg) flagError(msgField.current);
    if (errs.price) flagError(priceField.current);
    if (errs.agree) flagError(agreeRow.current);
    const bad = [['msg', msgField], ['price', priceField], ['agree', agreeRow]].find(([k]) => errs[k]);
    if (bad) { bad[1].current.querySelector('input, textarea')?.focus(); return; }
    if (!take) {
      // A question about the request: a chat between me and the owner (they see it in Messages, with the request)
      const reqId = String(job.id).startsWith('own-') ? Number(String(job.id).slice(4)) : null;
      const chat = market.dm({ id: job.ownerId, name: job.owner, img: job.ownerImg }, me(), reqId);
      market.post(chat, 'pro', form.msg.trim());
    }
    if (take && !canTake(currentUser(), job.svc)) { setJobOpen(false); toast(t('jobs.onlyFor.' + takerOf(job.svc))); return; }
    if (take) {
      // The offer goes to the shared marketplace: the owner sees it in their dashboard, and it shows up
      // in the panel of the role you're signed in with (sitter / groomer / trainer)
      market.offer(job, me(), { price: toEur(Number(form.price), form.priceCur), amount: Number(form.price), cur: form.priceCur, msg: form.msg.trim() });
      ls.set('petpals:sentOffers', [...new Set([...ls.get('petpals:sentOffers', []), job.id])]);
    }
    setJobOpen(false);
    toast(t(take ? 'jobs.toastOffer' : 'jobs.toastMsg', { name: job.owner }));
    setPending(null);
  }

  const take = pending?.mode === 'take';

  return (
    <section id="jobs" className="section">
      <div className="container">
        <div className="section__head reveal">
          <div>
            <p className="eyebrow"><Icon name="briefcase" size="xs" /> <span>{t('jobs.eyebrow')}</span></p>
            <h2 className="section__title">{t('jobs.title')}</h2>
            <p className="section__lead" style={{ marginLeft: 0 }}>{t('jobs.lead')}</p>
          </div>
          <div className="sort">
            <label htmlFor="jobSort" className="text-muted">{t('nearby.sort')}</label>
            <select id="jobSort" value={sort} onChange={(e) => setSort(e.target.value)}>
              {['newest', 'closest', 'budget'].map((v) => <option key={v} value={v}>{t('jobs.sort.' + v)}</option>)}
            </select>
          </div>
        </div>
        {isProUser && (
          <div className="jobs-scope" role="tablist">
            <button type="button" role="tab" aria-selected={scope === 'mine'} onClick={() => setScope('mine')}>
              <Icon name="user-round" size="xs" /> {t('jobs.scope.mine')} <span>{forMe.length}</span>
            </button>
            <button type="button" role="tab" aria-selected={scope === 'all'} onClick={() => setScope('all')}>
              {t('jobs.scope.all')} <span>{all.length}</span>
            </button>
          </div>
        )}
        <div className="chips jobs-filter">
          <button type="button" className="chip" aria-pressed={svc === 'all'} onClick={() => setSvc('all')}>{t('jobs.all')}</button>
          {FILTERS.filter((s) => !(isProUser && scope === 'mine') || forMe.some((j) => j.svc === s)).map((s) => (
            <button key={s} type="button" className="chip" aria-pressed={svc === s} onClick={() => setSvc(s)}>
              <Icon name={JOB_SVC[s][1]} size="xs" /> <span>{t(JOB_SVC[s][0])}</span>
            </button>
          ))}
        </div>
        <div className="jobs-grid" aria-live="polite">
          {list.length ? list.slice(start, start + shown).map((j, i) => (
            <article key={j.id} className={`card job${j.mine ? ' is-mine' : ''}`} style={{ animationDelay: `${i * 50}ms`, '--tint': JOB_SVC[j.svc][2] }}>
              {/* the pet as a polaroid (white frame, its name, a strip of tape in the service's colour) + what is asked, how far */}
              <div className="job__top">
                <button type="button" className="job__polaroid" onClick={() => needAuth(() => setPetOf(j.id))} aria-label={t('pet.open', { name: j.pet })}>
                  <img className="job__pet" src={j.petImg} alt="" loading="lazy" />
                  <span>{`${j.pet} ${SPECIES_EMOJI[j.species] || ''}`.trim()}</span>
                </button>
                <div className="job__intro">
                  <span className="job__svc"><Icon name={JOB_SVC[j.svc][1]} size="xs" />{t(JOB_SVC[j.svc][0])}</span>
                  <h3 className="job__title">{jobTitle(j)}</h3>
                  {j.dist != null && <span className="job__dist"><Icon name="map-pin" size="xs" />{t('jobs.km', { km: num(locale, j.dist, 1) })}</span>}
                  <span className="job__dist job__posted" title={t('jobs.posted', { when: postedAgo(j.postedAt) })}><Icon name="clock" size="xs" />{postedAgo(j.postedAt)}</span>
                </div>
              </div>
              <div className="job__body">
              <div className="job__head">
                <button type="button" className="job__owner" onClick={() => needAuth(() => setOwnerOf(j.ownerId))} aria-label={t('own.open', { name: j.owner })}>
                  <img src={j.ownerImg} alt="" loading="lazy" />
                  <b>{j.owner}</b>
                </button>
                {j.verified && <Icon name="badge-check" size="sm" aria-label={t('jobs.verifiedOwner')} />}
              </div>
              <div className="job__meta">
                <span><Icon name="calendar" size="xs" />{jobDates(j)} · {j.time || t('dash.req.groom.anyTime')}</span>
                <span><Icon name={j.where === 'owner' ? 'home' : 'map'} size="xs" />{placeOfJob(t, j)}</span>
              </div>
              <GroomDetails services={j.services} size={j.size} flags={j.flags} names={j.svcNames} />
              {j.notes && <p className="job__notes">{j.notes}</p>}
              <JobChecklist items={j.checklist} />
              <div className="job__foot">
                <p className="job__budget">{jobBudget(j.budget)}<small className={j.offers ? '' : 'is-first'}>{j.offers ? t('jobs.offers', { n: j.offers }) : t('jobs.offers0')}</small></p>
                <div className="job__actions">
                  {j.mine ? (
                    <span className="pill pill--primary"><Icon name="user-round" size="xs" />{t('jobs.yours')}</span>
                  ) : sent.includes(j.id) ? (
                    <span className="pill pill--accent"><Icon name="check" size="xs" />{t('jobs.sent')}</span>
                  ) : (
                    <>
                      <button type="button" className="btn btn--soft btn--xs" onClick={() => openJob(j.id, 'msg')}><Icon name="message-circle" size="xs" /> {t('jobs.message')}</button>
                      {/* a signed-in provider of another kind can't take it (only sitters walk, only groomers groom…) */}
                      {currentUser() && PRO_ROLES.includes(currentUser().role) && !canTake(currentUser(), j.svc)
                        ? <span className="pill pill--muted" title={t('jobs.onlyFor.' + takerOf(j.svc))}><Icon name="lock" size="xs" />{t('jobs.onlyFor.' + takerOf(j.svc))}</span>
                        : <button type="button" className="btn btn--primary btn--xs" onClick={() => openJob(j.id, 'take')}><Icon name="hand-heart" size="xs" /> {t('jobs.take')}</button>}
                    </>
                  )}
                </div>
              </div>
              </div>
            </article>
          )) : <p className="jobs-empty">{t(isProUser && scope === 'mine' && all.length ? 'jobs.emptyMine' : 'jobs.empty')}</p>}
        </div>
        {list.length > PAGE && (() => {
          const pages = Math.ceil(list.length / PAGE);
          const first = Math.floor(start / PAGE) + 1, last = Math.min(pages, Math.ceil((start + shown) / PAGE)); // pages on screen
          const end = Math.min(list.length, start + shown);
          const toTop = () => document.getElementById('jobs')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
          const goPage = (n) => { setStart((n - 1) * PAGE); setShown(PAGE); toTop(); };
          // 1 … 4 5 6 … 12: the first, the last and the neighbours of the pages on screen
          const nums = [];
          for (let n = 1; n <= pages; n++) {
            if (n === 1 || n === pages || (n >= first - 1 && n <= last + 1)) nums.push(n);
            else if (nums[nums.length - 1] !== '…') nums.push('…');
          }
          return (
            <div className="jobs-more">
              {end < list.length
                ? <button type="button" className="btn btn--line" onClick={() => setShown((n) => n + PAGE)}>
                    <Icon name="chevron-down" size="sm" /> {t('jobs.more', { n: Math.min(PAGE, list.length - end), total: list.length })}
                  </button>
                : shown > PAGE && <button type="button" className="btn btn--ghost" onClick={() => { setShown(PAGE); toTop(); }}>{t('jobs.less')}</button>}
              <nav className="pager" aria-label={t('jobs.pages')}>
                <button type="button" className="pager__arrow" disabled={first === 1} onClick={() => goPage(first - 1)} aria-label={t('jobs.prev')}><Icon name="chevron-left" size="sm" /></button>
                {nums.map((n, i) => (n === '…'
                  ? <span key={'g' + i} className="pager__gap">…</span>
                  : <button key={n} type="button" className="pager__num" aria-current={n >= first && n <= last ? 'page' : undefined} onClick={() => goPage(n)}>{n}</button>))}
                <button type="button" className="pager__arrow" disabled={last === pages} onClick={() => goPage(last + 1)} aria-label={t('jobs.next')}><Icon name="chevron-right" size="sm" /></button>
              </nav>
              <small className="text-muted">{t('jobs.range', { a: start + 1, b: end, total: list.length })}</small>
            </div>
          );
        })()}
      </div>

      {/* Offer / message dialog */}
      <Modal open={jobOpen} onClose={() => setJobOpen(false)} base="pp-modal" labelledBy="jobModalTitle"
        panelAs="form" panelProps={{ noValidate: true, onSubmit }}>
        <div className="pp-modal__head">
          <h2 id="jobModalTitle">{job && (take ? t('jobs.offerTitle') : t('jobs.msgTitle', { name: job.owner }))}</h2>
          <button type="button" className="icon-btn icon-btn--plain" data-close aria-label={t('jobs.close')}><Icon name="x" /></button>
        </div>
        <div className="pp-modal__body">
          {job && (
            <div className="job-summary">
              <img src={job.petImg} alt="" />
              <div><b>{jobTitle(job)}</b><small>{job.owner} · {jobDates(job)} · {job.time || t('dash.req.groom.anyTime')}</small></div>
            </div>
          )}
          <div className={`field field--top${errors.msg ? ' is-error' : ''}`} ref={msgField}>
            <Icon name="message-circle" />
            <div className="field__body"><label htmlFor="jobMsg">{t('jobs.yourMsg')}</label>
              <textarea id="jobMsg" rows="4" value={form.msg} onChange={(e) => { setForm((f) => ({ ...f, msg: e.target.value })); setErrors((x) => ({ ...x, msg: false })); }} /></div>
          </div>
          {take && job && (
            <div>
              <div className={`field${errors.price ? ' is-error' : ''}`} ref={priceField}>
                <Icon name="wallet" />
                <div className="field__body"><label htmlFor="jobPrice">{t('jobs.yourPrice')}, {curSymbol(currency)}</label>
                  <input id="jobPrice" type="number" min="1" step="any" inputMode="decimal" value={shownPrice} onChange={(e) => { setForm((f) => ({ ...f, price: e.target.value, priceCur: currency })); setErrors((x) => ({ ...x, price: false })); }} /></div>
                <small className="text-muted" style={{ whiteSpace: 'nowrap', fontSize: '.75rem' }}>{t('jobs.priceHint', { p: ((s) => s.charAt(0).toLowerCase() + s.slice(1))(String(jobBudget(job.budget))) })}</small>
              </div>
              <label className={`job-agree${errors.agree ? ' is-error' : ''}`} ref={agreeRow}>
                <input type="checkbox" checked={form.agree} onChange={(e) => { setForm((f) => ({ ...f, agree: e.target.checked })); setErrors((x) => ({ ...x, agree: false })); }} /> <span>{t('jobs.agree')}</span>
              </label>
            </div>
          )}
        </div>
        <div className="pp-modal__foot">
          <button type="button" className="btn btn--line btn--sm" data-close>{t('jobs.cancel')}</button>
          <button type="submit" className="btn btn--primary btn--sm">{take ? t('jobs.send') : t('jobs.sendMsg')}</button>
        </div>
      </Modal>

      <OwnerProfile id={ownerOf} onClose={() => setOwnerOf(null)} jobs={all.filter((j) => j.ownerId === ownerOf)}
        title={jobTitle} dates={jobDates} budget={jobBudget}
        onRespond={(jobId) => { setOwnerOf(null); openJob(jobId, 'take'); }} />

      <PetProfile job={petOf ? all.find((x) => x.id === petOf) : null} onClose={() => setPetOf(null)}
        onOwner={(ownerId) => { setPetOf(null); setTimeout(() => setOwnerOf(ownerId), 250); }}
        onRespond={(jobId) => { setPetOf(null); openJob(jobId, 'take'); }} />

      {/* Guests: pet and owner profiles are for signed-in users */}
      <Modal open={authGate} onClose={() => setAuthGate(false)} base="pp-modal" labelledBy="authGateTitle" panelClass="pp-modal__panel--center">
        <button type="button" className="icon-btn icon-btn--plain pp-modal__x" data-close aria-label={t('jobs.close')}><Icon name="x" /></button>
        <span className="tile tile--accent" style={{ margin: '0 auto 1rem' }}><Icon name="lock" size="lg" /></span>
        <h2 id="authGateTitle">{t('jobs.auth.t')}</h2>
        <p className="text-muted">{t('jobs.auth.d')}</p>
        <div className="gate-actions">
          <Link to="/signup" className="btn btn--primary"><Icon name="user-plus" size="sm" /> <span>{t('nav.signup')}</span></Link>
          <Link to="/login" className="btn btn--line">{t('nav.login')}</Link>
        </div>
      </Modal>

      {/* Sitters-only gate */}
      <Modal open={gateOpen} onClose={() => setGateOpen(false)} base="pp-modal" labelledBy="gateTitle" panelClass="pp-modal__panel--center">
        <button type="button" className="icon-btn icon-btn--plain pp-modal__x" data-close aria-label={t('jobs.close')}><Icon name="x" /></button>
        <span className="tile tile--accent" style={{ margin: '0 auto 1rem' }}><Icon name="briefcase" size="lg" /></span>
        <h2 id="gateTitle">{t('jobs.gate.t')}</h2>
        {currentUser() ? <>
          <p className="text-muted">{t('jobs.gate.signedIn')}</p>
          <div className="gate-actions">
            {currentUser().role === 'owner' && <Link to="/dashboard/requests" className="btn btn--primary"><Icon name="clipboard-list" size="sm" /> <span>{t('jobs.gate.myReq')}</span></Link>}
            <button type="button" className="btn btn--line" onClick={() => setGateOpen(false)}>{t('jobs.gate.ok')}</button>
          </div>
        </> : <>
        <p className="text-muted">{t('jobs.gate.d')}</p>
        <div className="gate-actions">
          <Link to="/signup?role=provider" className="btn btn--primary"><Icon name="user-plus" size="sm" /> <span>{t('jobs.gate.signup')}</span></Link>
          <Link to="/login" className="btn btn--line">{t('jobs.gate.login')}</Link>
        </div>
        </>}
      </Modal>
    </section>
  );
}

/* An owner's profile (name click on a request; signed-in users only): who they are, their town, languages, since when on
   PetPals, their pets (photo, kind, breed, age, temper) and all their open requests with "Respond".
   Private details (street, phone, door codes, health notes) stay hidden. */
const PET_EMOJI = { dog: '🐶', cat: '🐱', bird: '🐦', rabbit: '🐰', other: '🐾' };
/* "3 mo." / "2 y" from a birth date (null when unknown) */
const petAge = (t, birth) => {
  if (!birth) return null;
  const m = Math.max(0, Math.floor((Date.now() - new Date(birth + 'T12:00')) / (30.44 * 864e5)));
  return m < 12 ? t('own.months', { n: m || 1 }) : t('own.years', { n: Math.floor(m / 12) });
};

/* A pet's profile (click on the pet photo of a request; signed-in users only): photos, kind, breed, age, weight, sex,
   neutered, temperament, health (incl. last vaccination) and feeding, its owner and "Respond".
   The vet clinic stays private (the owner's dashboard only). */
function PetProfile({ job, onClose, onOwner, onRespond }) {
  const { t, locale } = useI18n();
  const last = useRef(null);
  if (job) last.current = job; // keep showing it while the dialog animates closed
  const j = last.current;
  const [main, setMain] = useState(0);
  useEffect(() => { setMain(0); }, [job?.id]);
  const pet = j ? (ls.get(userKey(j.ownerId, 'pets'), []) || []).find((p) => p.name === j.pet) : null;
  const photos = j ? [...new Set([j.petImg, ...(pet?.photos || [])].filter(Boolean))] : [];
  const species = pet?.species || j?.species || 'other';
  const facts = [
    ['cake', 'dash.age', petAge(t, pet?.birth) || '—'],
    ['weight', 'dash.weight', pet?.weight != null ? t('dash.kg', { n: num(locale, pet.weight) }) : '—'],
    ['heart', 'dash.sex', pet?.sex ? t('dash.' + pet.sex) : '—'],
    ['shield-check', 'dash.neutered', pet?.neut ? t('dash.' + pet.neut) : '—'],
  ];
  // what a sitter needs to know: health (tags + the owner's note, last vaccination) and feeding (food, times a day, details)
  const health = pet?.healthTags || [];
  const feed = [...(pet?.feedTags || []).map((k) => t('dash.feed.' + k)), ...(pet?.feedTags?.length && pet?.feedTimes ? [t('dash.feed.times', { n: pet.feedTimes })] : [])];
  const longDate = (iso) => new Intl.DateTimeFormat(locale, { day: 'numeric', month: 'long', year: 'numeric' }).format(new Date(iso + 'T12:00'));
  return (
    <Modal open={!!job} onClose={onClose} base="pp-modal" labelledBy="petProfileTitle" panelClass="prof">
      {j && (
        <>
          <div className="prof__cover" aria-hidden="true" />
          <button type="button" className="prof__x" data-close aria-label={t('jobs.close')}><Icon name="x" /></button>
          <div className="prof__head">
            <img className="prof__photo pet-prof__photo" src={photos[main]} alt={j.pet} />
            <div className="prof__who">
              <h2 id="petProfileTitle">{j.pet} {PET_EMOJI[species] || '🐾'}</h2>
              <p className="prof__role">{[speciesName(t, pet || { species }), pet?.breed].filter(Boolean).join(' · ')}</p>
            </div>
          </div>
          {photos.length > 1 && (
            <div className="pet-prof__thumbs">
              {photos.map((src, k) => (
                <button key={src} type="button" aria-current={k === main} aria-label={String(k + 1)} onClick={() => setMain(k)}><img src={src} alt="" /></button>
              ))}
            </div>
          )}

          <div className="prof__facts prof__facts--4">
            {facts.map(([ic, key, v]) => <div key={key}><Icon name={ic} size="sm" /><b>{v}</b><span>{t(key)}</span></div>)}
          </div>

          <div className="prof__body">
            {pet?.traits?.length > 0 && (
              <section>
                <h3 className="prof__h">{t('pet.traits')}</h3>
                <div className="prof__chips">{pet.traits.map((k) => <span key={k} className="prof__chip">{t('dash.trait.' + k)}</span>)}</div>
              </section>
            )}
            {(health.length > 0 || pet?.health || pet?.vacc) && (
              <section>
                <h3 className="prof__h">{t('dash.health')}</h3>
                {health.length > 0 && <div className="prof__chips">{health.map((k) => <span key={k} className={`prof__chip${k === 'healthy' ? '' : ' prof__chip--warn'}`}>{t('dash.health.' + k)}</span>)}</div>}
                {pet?.health && <p className="pet-prof__note">{pet.health}</p>}
                {pet?.vacc && <p className="pet-prof__line"><Icon name="syringe" size="xs" /> {t('dash.lastVacc')}: <b>{longDate(pet.vacc)}</b></p>}
              </section>
            )}
            {(feed.length > 0 || pet?.care) && (
              <section>
                <h3 className="prof__h">{t('dash.feeding')}</h3>
                {feed.length > 0 && <div className="prof__chips">{feed.map((s) => <span key={s} className="prof__chip">{s}</span>)}</div>}
                {pet?.care && <p className="pet-prof__note">{pet.care}</p>}
              </section>
            )}
            <section>
              <h3 className="prof__h">{t('pet.owner')}</h3>
              <button type="button" className="pet-prof__owner" onClick={() => onOwner(j.ownerId)} aria-label={t('own.open', { name: j.owner })}>
                <img src={j.ownerImg} alt="" /><b>{j.owner}</b><Icon name="chevron-right" size="sm" />
              </button>
            </section>
            {!j.mine && <button type="button" className="btn btn--primary pet-prof__cta" onClick={() => onRespond(j.id)}>{t('own.respond')}</button>}
          </div>
        </>
      )}
    </Modal>
  );
}
function OwnerProfile({ id, onClose, jobs, title, dates, budget, onRespond }) {
  const { t, locale } = useI18n();
  const last = useRef(null);
  if (id) last.current = id; // keep showing it while the dialog animates closed
  const oid = last.current;
  const acc = oid ? readAccount(oid) : null;
  const prof = acc?.profile || {};
  const u = oid ? userById(oid) : null;
  const pets = oid ? (ls.get(userKey(oid, 'pets'), []) || []) : [];
  const name = `${prof.first || ''} ${prof.last ? prof.last.charAt(0) + '.' : ''}`.trim() || jobs[0]?.owner || '';
  const langs = String(prof.langs || '').split(/[,;]/).map((x) => x.trim()).filter(Boolean);
  const since = u?.createdAt ? new Intl.DateTimeFormat(locale, { month: 'long', year: 'numeric' }).format(new Date(u.createdAt)) : null;
  const known = jobs.filter((j) => j.dist != null);
  const age = (birth) => petAge(t, birth);
  return (
    <Modal open={!!id} onClose={onClose} base="pp-modal" labelledBy="ownerProfileTitle" panelClass="prof">
      {oid && (
        <>
          <div className="prof__cover prof__cover--owner" aria-hidden="true" />
          <button type="button" className="prof__x" data-close aria-label={t('jobs.close')}><Icon name="x" /></button>
          <div className="prof__head">
            <img className="prof__photo" src={acc?.avatar || jobs[0]?.ownerImg} alt="" />
            <div className="prof__who">
              <h2 id="ownerProfileTitle">{name}</h2>
              <p className="prof__role">{t('own.role')}{prof.city ? ` · ${prof.city}` : ''}</p>
              <div className="prof__badges">
                {jobs[0]?.verified && <span className="pill pill--accent"><Icon name="badge-check" size="xs" />{t('own.verified')}</span>}
                {/* how providers rated this owner after their jobs (lib/reviews.js ownerReviews) */}
                {(() => { const r = ownerRating(readMarket(), oid); return r.rating != null ? <span className="pill pill--star">★ {num(locale, r.rating, 1)} · {t('cab.orv.fromPros', { n: r.count })}</span> : null; })()}
                {since && <span className="pill pill--muted"><Icon name="calendar" size="xs" />{t('own.since', { when: since })}</span>}
              </div>
            </div>
          </div>

          <div className="prof__facts">
            <div><Icon name="paw-print" size="sm" /><b>{pets.length}</b><span>{t('own.petsN')}</span></div>
            <div><Icon name="megaphone" size="sm" /><b>{jobs.length}</b><span>{t('own.openN')}</span></div>
            <div><Icon name="map-pin" size="sm" /><b>{known.length ? `${num(locale, Math.round(Math.min(...known.map((j) => j.dist)) * 10) / 10)} km` : '—'}</b><span>{t('own.fromYou')}</span></div>
          </div>

          <div className="prof__body">
            {pets.length > 0 && (
              <section>
                <h3 className="prof__h">{t('own.pets')}</h3>
                <ul className="own__pets">{pets.map((p) => (
                  <li key={p.name}>
                    <img src={(p.photos || []).find((x) => String(x).startsWith('http')) || jobs.find((j) => j.pet === p.name)?.petImg} alt="" />
                    <div>
                      <b>{PET_EMOJI[p.species] || '🐾'} {p.name}</b>
                      <span>{[p.breed, age(p.birth)].filter(Boolean).join(' · ')}</span>
                    </div>
                  </li>
                ))}</ul>
              </section>
            )}
            {langs.length > 0 && (
              <section>
                <h3 className="prof__h">{t('prof.langs')}</h3>
                <div className="prof__chips">{langs.map((l) => <span key={l} className="prof__chip">{l}</span>)}</div>
              </section>
            )}
            <section>
              <h3 className="prof__h">{t('own.requests')}{jobs.length > 0 && <span className="prof__h-n">{jobs.length}</span>}</h3>
              {jobs.length ? (
                <ul className="own__reqs">{jobs.map((j) => (
                  <li key={j.id}>
                    <img src={j.petImg} alt="" />
                    <div>
                      <b>{title(j)}</b>
                      <span>{dates(j)} · {j.time || t('dash.req.groom.anyTime')}</span>
                      <span className="own__budget">{budget(j.budget)}</span>
                    </div>
                    {!j.mine && <button type="button" className="btn btn--primary btn--sm" onClick={() => onRespond(j.id)}>{t('own.respond')}</button>}
                  </li>
                ))}</ul>
              ) : <p className="prof__empty">{t('own.noRequests')}</p>}
            </section>
          </div>
        </>
      )}
    </Modal>
  );
}
