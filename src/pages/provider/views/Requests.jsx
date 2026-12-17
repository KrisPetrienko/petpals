/* Requests (sitter, groomer and trainer cabinets): a day grid with a panel on the right.
   - Schedule: four groups of rows — direct offers waiting for my answer, owners' open requests nearby (within my
     distance), my offers waiting for the owner, accepted jobs. Each row is a pet; its bar covers the request's days.
     Days I already have work on are shaded; a request that falls on them gets a red edge.
     Filters: status chips, distance, service, "only what fits"; arrows move the 10-day window by a week.
   - Archive: finished jobs, offers the owner answered, expired / declined / cancelled ones and requests I declined
     (they can be restored), with a result filter and month groups.
   - Panel: everything about the selected row and its actions — offer / decline (modals in core.jsx), accept with a
     discount / decline a direct offer (AnswerModal), withdraw an offer, cancel an accepted booking, restore, chat. */
import { useEffect, useMemo, useState } from 'react';
import Icon from '../../../components/Icon.jsx';
import ShowMore, { useShowMore } from '../../../components/ShowMore.jsx';
import GroomDetails from '../../../components/GroomDetails.jsx';
import JobChecklist from '../../../components/JobChecklist.jsx';
import { useDash, useFmt } from '../../dashboard/shared.jsx';
import { AnswerModal } from '../Invites.jsx';
import { RADII, SPECIES_EMOJI, nearJobs, placeOfJob, radiusOf, useJobFmt } from '../shared.jsx';
import { hoursLeft } from '../../../lib/invites.js';
import { checklistOf, offerEur, offerStatusKey } from '../../../lib/market.js';
import { ymd } from '../../../lib/utils.js';

const DAYS = 10;
const STATUSES = ['all', 'new', 'near', 'sent', 'accepted'];
const SECTIONS = ['new', 'near', 'sent', 'accepted'];
/* an accepted job whose last day (and end time) has passed is done */
const endOf = (x) => {
  const end = String(x.time || '').split(/[–-]/)[1]?.trim().slice(0, 5) || '23:59';
  return new Date(`${x.to || x.from}T${end}`).getTime() || 0;
};
const TAB_OF = (x) => (x.status === 'invited' ? 'new' : x.status === 'accepted' ? (x.from && endOf(x) < Date.now() ? 'done' : 'accepted') : 'closed');
const addDays = (iso, n) => { const x = new Date(iso + 'T00:00'); x.setDate(x.getDate() + n); return ymd(x); };
const daysOf = (from, to) => { const out = []; for (let d = from; d && d <= (to || from) && out.length < 400; d = addDays(d, 1)) out.push(d); return out; };
/* the bell / search / "see all" links name an old tab: where it is now */
const FROM_TAB = { near: ['schedule', 'near'], new: ['schedule', 'new'], sent: ['schedule', 'sent'], accepted: ['schedule', 'accepted'], done: ['archive'], closed: ['archive'], hidden: ['archive'] };

export default function Requests() {
  const f = useFmt();
  const d = useDash();
  const jf = useJobFmt();
  const { t } = f;
  const today = ymd(new Date());

  const start0 = FROM_TAB[d.reqTab] || (d.invites?.length ? ['schedule', 'new'] : ['schedule', 'all']);
  const [mode, setMode] = useState(start0[0]);
  const [status, setStatus] = useState(start0[1] || 'all');
  useEffect(() => { const x = FROM_TAB[d.reqTab]; if (x) { setMode(x[0]); if (x[1]) setStatus(x[1]); } }, [d.reqTab]);
  const [svc, setSvc] = useState('all');
  const [fits, setFits] = useState(false);
  const [week, setWeek] = useState(0);
  const [sel, setSel] = useState(null); // key of the row in the panel (null = the first one, on wide screens)
  const [answer, setAnswer] = useState(null); // { x, mode: 'accept' | 'decline' }

  const from = addDays(today, week * 7);
  const days = useMemo(() => Array.from({ length: DAYS }, (_, i) => addDays(from, i)), [from]);

  /* ---------- rows ---------- */
  const offers = useMemo(() => d.myOffers.filter((x) => x.invite || ['accepted', 'declined', 'cancelled', 'expired'].includes(x.status)), [d.myOffers]);
  const busyDays = useMemo(() => {
    const s = new Set();
    // whole days only: a stay or a sitting, or work over several days (a salon's 1-hour slots don't fill a day)
    const allDay = (x) => ['boarding', 'sitting'].includes(x.svc) || (x.to && x.to !== x.from);
    offers.filter((x) => TAB_OF(x) === 'accepted' && allDay(x)).forEach((x) => daysOf(x.from, x.to).forEach((k) => s.add(k)));
    (d.bookings || []).filter((b) => ['boarding', 'sitting'].includes(b.svc) && ['upcoming', 'active'].includes(b.status) && b.start).forEach((b) => daysOf(ymd(new Date(b.start)), ymd(new Date(b.end || b.start))).forEach((k) => s.add(k)));
    return s;
  }, [offers, d.bookings]);
  const clashOf = (it) => (it.sec === 'accepted' ? [] : daysOf(it.from, it.to).filter((k) => busyDays.has(k)));

  const ofJob = (j, sec, offer) => ({
    key: 'j-' + j.id, sec, j, offer, svc: j.svc, pet: j.pet, species: j.species, petImg: j.petImg, owner: j.owner, ownerImg: j.ownerImg,
    from: j.from, to: j.to, time: j.time, dist: j.dist, notes: j.notes, checklist: j.checklist,
    price: offer ? f.money2(offerEur(offer)) : jf.budget(j.budget), where: placeOfJob(t, j),
    short: offer ? f.money(Math.round(offerEur(offer))) : j.budget?.amount != null ? f.money(j.budget.amount) : j.budget?.kind === 'price' ? t('prq.rates') : jf.budget(j.budget),
  });
  const ofOffer = (x, sec) => ({
    key: 'o-' + x.id, sec, x, svc: x.svc, pet: x.pet, species: x.species, petImg: x.petImg, owner: x.owner, ownerImg: x.ownerImg,
    from: x.from, to: x.to, time: x.time, dist: x.dist, notes: x.notes, checklist: checklistOf(d.mk, x.reqId)?.items,
    price: f.money2(offerEur(x)), short: f.money(Math.round(offerEur(x))), where: t(x.where === 'owner' ? 'pro.inv.atOwner' : 'pro.inv.atMine'),
  });

  const near = nearJobs(d);
  const groups = {
    new: offers.filter((x) => TAB_OF(x) === 'new').sort((a, b) => a.expiresAt - b.expiresAt).map((x) => ofOffer(x, 'new')),
    near: near.map((j) => ofJob(j, 'near')),
    sent: d.allJobs.filter((j) => d.jobState(j) === 'sent' && d.offerOf(j)?.status === 'pending').map((j) => ofJob(j, 'sent', d.offerOf(j))),
    accepted: offers.filter((x) => TAB_OF(x) === 'accepted').sort((a, b) => (a.from || '').localeCompare(b.from || '')).map((x) => ofOffer(x, 'accepted')),
  };
  const services = [...new Set(Object.values(groups).flat().map((it) => it.svc).filter(Boolean))];
  const pass = (it) => (svc === 'all' || it.svc === svc) && (!fits || !['new', 'near'].includes(it.sec) || !clashOf(it).length);
  const shown = Object.fromEntries(SECTIONS.map((k) => [k, status === 'all' || status === k ? groups[k].filter(pass) : []]));
  const count = Object.fromEntries(SECTIONS.map((k) => [k, groups[k].length]));
  count.all = SECTIONS.reduce((s, k) => s + count[k], 0);

  /* ---------- archive ---------- */
  const archive = useMemo(() => {
    const closed = offers.filter((x) => ['done', 'closed'].includes(TAB_OF(x))).map((x) => {
      const it = ofOffer(x, 'archive');
      it.res = TAB_OF(x) === 'done' ? 'done' : x.cancelledBy === 'pro' ? 'cancelledByMe' : x.invite ? x.status : offerStatusKey(d.mk, x);
      it.ts = x.ts || new Date((x.from || today) + 'T00:00').getTime();
      return it;
    });
    const hidden = d.allJobs.filter((j) => d.jobState(j) === 'hidden').map((j) => {
      const o = d.offerOf(j);
      const it = ofJob(j, 'archive', o);
      it.res = o?.refusedFrom === 'pending' ? 'withdrawn' : 'refused';
      it.hidden = true;
      it.ts = o?.ts || j.postedAt || 0;
      return it;
    });
    return [...closed, ...hidden].sort((a, b) => b.ts - a.ts);
  }, [offers, d.allJobs, d.mk]); // eslint-disable-line react-hooks/exhaustive-deps

  /* ---------- selection ---------- */
  const visible = mode === 'archive' ? archive : SECTIONS.flatMap((k) => shown[k]);
  const every = [...SECTIONS.flatMap((k) => groups[k]), ...archive];
  const picked = sel && every.find((it) => it.key === sel);
  const cur = picked || visible[0] || null;
  // opened from a chat message: show that offer
  useEffect(() => {
    if (!d.focusInv) return;
    const it = every.find((x) => x.x?.id === d.focusInv);
    if (it) { setMode(it.sec === 'archive' ? 'archive' : 'schedule'); setStatus('all'); setSel(it.key); }
    d.setFocusInv(null);
  }, [d.focusInv]); // eslint-disable-line react-hooks/exhaustive-deps
  // a direct offer in the panel for a moment = seen
  useEffect(() => {
    const x = cur?.x;
    if (!x || x.status !== 'invited' || !d.markSeen || d.seenInv?.includes(x.id)) return undefined;
    const tm = setTimeout(() => d.markSeen(x.id), 1200);
    return () => clearTimeout(tm);
  }, [cur?.key]); // eslint-disable-line react-hooks/exhaustive-deps

  const radius = radiusOf(d);
  const radii = d.radii || RADII;
  const wider = radii.find((r) => r > radius) ?? 0;
  const farther = d.newJobs.length - near.length;
  const fmtDay = (iso, o) => new Intl.DateTimeFormat(f.locale, o).format(new Date(iso + 'T00:00'));
  const range = `${fmtDay(days[0], { day: 'numeric', month: 'short' })} – ${fmtDay(days[DAYS - 1], { day: 'numeric', month: 'short' })}`;

  return (
    <section className="dash-view prq">
      <div className="dash-head prq-head">
        <div>
          <h1 className="dash-h1">{t('pro.nav.requests')}</h1>
          <p className="dash-lead">{t('pro.req.leadInv')}</p>
        </div>
        {d.toggleAvailable && (
          <div className="prq-avail">
            <button type="button" className="dash-switch" role="switch" aria-checked={d.available} aria-label={t('pro.avail.title')} onClick={d.toggleAvailable} />
            <span><b>{t('pro.avail.title')}</b><small>{d.available ? t('pro.avail.on', { km: d.settings?.radius ?? radius }) : t('pro.avail.off')}</small></span>
          </div>
        )}
      </div>

      <div className="prq-tools">
        <div className="prq-seg" role="tablist">
          <button type="button" role="tab" aria-selected={mode === 'schedule'} onClick={() => { setMode('schedule'); setSel(null); }}><Icon name="calendar-days" size="xs" /> {t('prq.schedule')}</button>
          <button type="button" role="tab" aria-selected={mode === 'archive'} onClick={() => { setMode('archive'); setSel(null); }}><Icon name="archive" size="xs" /> {t('prq.archive')} <small>{archive.length}</small></button>
        </div>
        {mode === 'schedule' && (
          <div className="prq-week">
            <button type="button" className="icon-btn" aria-label={t('ocal.prev')} disabled={week <= 0} onClick={() => setWeek(week - 1)}><Icon name="chevron-left" size="sm" /></button>
            <b>{range}</b>
            <button type="button" className="icon-btn" aria-label={t('ocal.next')} onClick={() => setWeek(week + 1)}><Icon name="chevron-right" size="sm" /></button>
          </div>
        )}
        <div className="prq-filters">
          {d.setRadius && mode === 'schedule' && (
            <label className="prq-select"><Icon name="map-pin" size="xs" />
              <select value={radius} aria-label={t('cab.req.radius')} onChange={(e) => d.setRadius(Number(e.target.value))}>
                {radii.map((r) => <option key={r} value={r}>{r ? t('pro.stat.within', { km: r }) : t('cab.req.any')}</option>)}
              </select>
            </label>
          )}
          {services.length > 1 && (
            <label className="prq-select"><Icon name="tags" size="xs" />
              <select value={svc} aria-label={t('prq.allSvc')} onChange={(e) => setSvc(e.target.value)}>
                <option value="all">{t('prq.allSvc')}</option>
                {services.map((k) => <option key={k} value={k}>{f.svcName(k)}</option>)}
              </select>
            </label>
          )}
          {mode === 'schedule' && (
            <label className="prq-fits">
              <button type="button" className="dash-switch" role="switch" aria-checked={fits} onClick={() => setFits(!fits)} />
              <span>{t('prq.fits')}</span>
            </label>
          )}
        </div>
      </div>

      {mode === 'schedule' && (
        <div className="prq-chips">
          {STATUSES.map((k) => (
            <button key={k} type="button" className={`${status === k ? 'is-on' : ''}${k === 'new' && count.new ? ' is-need' : ''}`} onClick={() => { setStatus(k); setSel(null); }}>
              {t(k === 'all' ? 'rq.all' : k === 'accepted' ? 'pro.req.inv.accepted' : k === 'sent' ? 'cab.req.sent' : 'cab.req.tab.' + k)} <b>{count[k]}</b>
            </button>
          ))}
        </div>
      )}

      {d.cancels?.length > 0 && <CancelBanner />}

      <div className={`prq-main${picked ? ' has-pick' : ''}`}>
        <div className="prq-left">
          {mode === 'schedule' ? (
            <>
              <div className="card prq-grid" style={{ '--n': DAYS }}>
                <div className="prq-row prq-row--head">
                  <div className="prq-lbl">{busyDays.size > 0 && <small>{t('prq.busyHint')}</small>}</div>
                  <div className="prq-track">
                    {days.map((k) => (
                      <div key={k} className={`prq-day${k === today ? ' is-today' : ''}${busyDays.has(k) ? ' is-busy' : ''}${[0, 6].includes(new Date(k + 'T00:00').getDay()) ? ' is-we' : ''}`}>
                        <small>{fmtDay(k, { weekday: 'short' })}</small>
                        <b>{fmtDay(k, { day: 'numeric' })}</b>
                        {busyDays.has(k) && <i>{t('prq.busy')}</i>}
                      </div>
                    ))}
                  </div>
                </div>
                {SECTIONS.map((k) => shown[k].length > 0 && (
                  <div key={k} className="prq-sec">
                    <p className={`prq-sec__head${k === 'new' ? ' is-need' : ''}`}>{t('prq.sec.' + k)} · {shown[k].length}</p>
                    {shown[k].map((it) => (
                      <Row key={it.key} it={it} days={days} busyDays={busyDays} clash={clashOf(it).length > 0 || !!(it.x && it.sec === 'new' && d.inviteProblem?.(it.x))}
                        on={cur?.key === it.key} onPick={() => setSel(it.key)} />
                    ))}
                    {k === 'near' && radius > 0 && farther > 0 && d.setRadius && (
                      <div className="prq-more"><button type="button" className="btn btn--line btn--sm" onClick={() => d.setRadius(wider)}>{t('cab.req.wider')} · {t('prq.more', { n: farther })}</button></div>
                    )}
                  </div>
                ))}
              </div>
              {!visible.length && (
                <div className="card prq-empty">
                  <Icon name="search-x" />
                  <p>{t(count.all ? 'prq.noneFilter' : 'cab.req.emptyNear')}</p>
                  {radius > 0 && d.setRadius && <button type="button" className="btn btn--soft btn--sm" onClick={() => d.setRadius(wider)}>{t('cab.req.wider')}</button>}
                </div>
              )}
            </>
          ) : (
            <Archive items={archive.filter((it) => svc === 'all' || it.svc === svc)} cur={cur} onPick={(it) => setSel(it.key)} />
          )}
        </div>

        {cur ? (
          <Panel key={cur.key} it={cur} clash={clashOf(cur)} onClose={() => setSel(null)} onAnswer={setAnswer} />
        ) : (
          <aside className="card prq-pnl prq-pnl--empty"><Icon name="inbox" /><p>{t('prq.pick')}</p></aside>
        )}
        {picked && <button type="button" className="prq-scrim" aria-label={t('dash.close')} onClick={() => setSel(null)} />}
      </div>
      <AnswerModal answer={answer} onClose={() => setAnswer(null)} />
    </section>
  );
}

/* One row of the grid: the pet on the left, a bar over its days (or where it is, when outside the window) */
function Row({ it, days, busyDays, clash, on, onPick }) {
  const f = useFmt();
  const jf = useJobFmt();
  const { t } = f;
  const first = days[0];
  const last = days[days.length - 1];
  const to = it.to || it.from;
  const inView = it.from && it.from <= last && to >= first;
  const s = inView ? Math.max(0, days.indexOf(it.from < first ? first : it.from)) : 0;
  const e = inView ? days.indexOf(to > last ? last : to) : 0;
  const sub = it.sec === 'new' ? t('pro.inv.left', { h: hoursLeft(it.x) })
    : it.sec === 'near' ? (it.j.offers ? t('jobs.offers', { n: it.j.offers }) : t('jobs.offers0'))
      : it.sec === 'sent' ? t('prq.waitOwner')
        : it.from <= ymd(new Date()) && to >= ymd(new Date()) ? t('prq.now') : it.time || '';
  return (
    <div className={`prq-row${on ? ' is-on' : ''}`}>
      <button type="button" className={`prq-lbl rqk-${it.svc}`} onClick={onPick}>
        <img src={it.petImg} alt="" />
        <span><b>{it.pet} {SPECIES_EMOJI[it.species] || ''}</b><small><i />{f.svcName(it.svc)}{it.dist != null ? ` · ${jf.km(it.dist)}` : ''}</small></span>
      </button>
      <div className="prq-track">
        {days.map((k) => <div key={k} className={`prq-cell${busyDays.has(k) ? ' is-busy' : ''}${[0, 6].includes(new Date(k + 'T00:00').getDay()) ? ' is-we' : ''}`} />)}
        {inView ? (
          <button type="button" className={`prq-bar rqk-${it.svc}${e === s ? (s >= days.length - 2 ? ' is-one is-end' : ' is-one') : ''}${it.sec === 'accepted' ? ' is-mine' : ''}${clash ? ' is-clash' : ''}${on ? ' is-on' : ''}`}
            style={{ gridColumn: `${s + 1} / ${e + 2}` }} onClick={onPick} title={`${f.dateRange(it.from, to)} · ${it.price}`}>
            <i />{clash && <Icon name="alert-triangle" size="xs" />}<b>{it.short}</b>
            {e - s >= 1 && <small className={it.sec === 'new' ? 'is-need' : ''}>{sub}</small>}
          </button>
        ) : (
          <button type="button" className="prq-out" style={{ gridColumn: `1 / ${days.length + 1}` }} onClick={onPick}>
            {it.from && it.from < first ? '← ' : ''}{it.from ? f.dateRange(it.from, to) : t('dash.req.groom.anyTime')}{it.from && it.from > last ? ' →' : ''}
          </button>
        )}
      </div>
    </div>
  );
}

/* The panel: photo, the facts, checks, owner's notes and checklist, and the actions for this row's state */
function Panel({ it, clash, onClose, onAnswer }) {
  const f = useFmt();
  const d = useDash();
  const jf = useJobFmt();
  const { t } = f;
  const x = it.x;
  const j = it.j;
  const chat = (id) => { d.go('messages'); setTimeout(() => d.openConv(id), 0); };
  const open = x?.status === 'invited';
  const busy = open ? d.inviteProblem?.(x) || null : null;
  const pick = open && x.pick ? new Date(x.pick.start) : null;
  const waitPick = open && !pick && (x.askPick || x.slots?.length > 0);
  const pickWhen = pick ? `${new Intl.DateTimeFormat(f.locale, { weekday: 'short', day: 'numeric', month: 'short' }).format(pick)}, ${String(pick.getHours()).padStart(2, '0')}:${String(pick.getMinutes()).padStart(2, '0')}` : '';
  const offer = it.offer;
  const pill = it.sec === 'new' ? ['need', t('pro.inv.left', { h: hoursLeft(x) })]
    : it.sec === 'near' ? ['wait', t('cab.req.tab.near')]
      : it.sec === 'sent' ? ['wait', t('pro.offer.pending')]
        : it.sec === 'accepted' ? ['ok', t('pro.inv.st.accepted')]
          : [it.res === 'done' ? 'ok' : ['cancelled', 'cancelledByMe'].includes(it.res) ? 'bad' : 'wait', resLabel(t, it.res)];
  const reason = x?.status === 'declined' && x.declineReason ? [t('pro.refuse.yourReason'), t('pro.inv.r.' + x.declineReason), x.declineNote]
    : x?.status === 'cancelled' ? [t('pro.cancel.reason'), x.cancelReason ? t((x.cancelledBy === 'pro' ? 'pro.bc.r.' : 'dash.cr.') + x.cancelReason) : t('pro.cancel.noReason'), x.cancelNote]
      : offer?.status === 'refused' && offer.refuseReason ? [t('pro.refuse.yourReason'), t('pro.inv.r.' + offer.refuseReason), offer.refuseNote] : null;

  /* actions: a row of quiet secondary buttons, then one big main button */
  const act = (key, icon, label, onClick, danger) => (
    <button key={key} type="button" className={`prq-act${danger ? ' is-danger' : ''}`} onClick={onClick}><Icon name={icon} size="sm" /> {label}</button>
  );
  const go = (icon, label, onClick) => <button type="button" className="btn btn--primary prq-go" onClick={onClick}><Icon name={icon} size="sm" /> {label}</button>;
  const sec = [];
  let main = null;
  if (x || offer) sec.push(act('chat', 'message-circle', t('pro.inv.chat'), () => chat('m-' + (x || offer).id)));
  if (it.sec === 'near') { sec.push(act('no', 'x', t('pro.req.decline'), () => d.openRefuse(j.id), true)); main = go('send', t('pro.req.confirm'), () => d.openOffer(j.id)); }
  if (it.sec === 'sent') sec.push(act('wd', 'rotate-ccw', t('pro.req.withdraw'), () => d.openRefuse(j.id), true));
  if (open && busy && !pick && !waitPick && d.askOwnerPick) main = go('calendar-clock', t('inv.busy.propose'), () => d.askOwnerPick(x));
  if (open && pick) { if (d.askOwnerPick) sec.push(act('again', 'calendar-clock', t('inv.busy.again'), () => d.askOwnerPick(x))); main = go('check', t('slot.confirm'), () => d.confirmPick(x)); }
  if (open && !pick && !waitPick) { sec.push(act('no', 'x', t('pro.inv.decline'), () => onAnswer({ x, mode: 'decline' }), true)); if (!busy) main = go('check', t('pro.inv.acceptBtn', { total: f.money2(offerEur(x)) }), () => onAnswer({ x, mode: 'accept' })); }
  if (it.sec === 'accepted' && d.openCancelBooking && (x.from || '') >= ymd(new Date())) sec.push(act('cancel', 'calendar-x', t('pro.bc.actReq'), () => d.openCancelBooking(x.id), true));
  if (it.hidden) main = go('rotate-ccw', t('pro.req.restore'), () => d.restoreJob(j.id));

  return (
    <aside className={`card prq-pnl rqk-${it.svc}`} aria-label={`${f.svcName(it.svc)} · ${it.pet}`}>
      <div className="prq-pnl__ph">
        <img src={it.petImg} alt="" />
        <span className={`prq-pill is-${pill[0]}`}><i />{pill[1]}</span>
        <button type="button" className="icon-btn prq-pnl__x" aria-label={t('dash.close')} onClick={onClose}><Icon name="x" size="sm" /></button>
        <div className="prq-pnl__cap">
          <div><small><i />{f.svcName(it.svc)}</small><h2>{it.pet} {SPECIES_EMOJI[it.species] || ''}</h2></div>
          <img className="prq-pnl__own" src={it.ownerImg} alt="" title={it.owner} />
        </div>
      </div>
      <div className="prq-pnl__body">
        <dl className="prq-facts">
          <div><dt>{t('prq.when')}</dt><dd>{it.from ? f.dateRange(it.from, it.to || it.from) : '—'}</dd></div>
          <div><dt>{t('prq.time')}</dt><dd>{it.time || t('dash.req.groom.anyTime')}</dd></div>
          <div><dt>{t('prq.where')}</dt><dd>{it.where}{it.dist != null ? ` · ${jf.km(it.dist)}` : ''}</dd></div>
          {x?.invite && <div><dt>{t('prq.price')}</dt><dd>{x.discount ? t('pro.inv.withDiscount', { off: f.money2(x.discount) }) : t('pro.inv.byRates')}</dd></div>}
          {j && it.sec !== 'sent' && <div><dt>{t('prq.offers')}</dt><dd>{j.offers ? t('jobs.offers', { n: j.offers }) : t('jobs.offers0')}</dd></div>}
        </dl>

        {['new', 'near'].includes(it.sec) && (
          busy ? <p className="prq-chk is-no"><Icon name="calendar-x" size="xs" /><span>{busy.msg}</span></p>
            : clash.length ? <p className="prq-chk is-no"><Icon name="alert-triangle" size="xs" /><span>{t('prq.clash', { days: clash.map((k) => f.shortDate(k)).join(', ') })}</span></p>
              : <p className="prq-chk"><Icon name="calendar-check" size="xs" /><span>{t('prq.free')}</span></p>
        )}
        {it.sec === 'new' && <p className="prq-chk is-need"><Icon name="hand-heart" size="xs" /><span>{t('prq.direct')}</span></p>}
        {waitPick && <p className="prq-chk is-need"><Icon name="hourglass" size="xs" /><span>{t('inv.busy.wait')}</span></p>}
        {pick && <p className="prq-chk"><Icon name="calendar-check" size="xs" /><span>{t('inv.busy.picked', { when: pickWhen })}</span></p>}
        {reason && <p className="prq-chk is-no"><Icon name="message-square-text" size="xs" /><span><b>{reason[0]}:</b> {reason[1]}{reason[2] ? <> — <q>{reason[2]}</q></> : null}</span></p>}

        <GroomDetails services={(j || x)?.services} size={(j || x)?.size} flags={(j || x)?.flags} names={(j || x)?.svcNames} compact />
        {it.notes && <p className="prq-note">{it.notes}</p>}
        <JobChecklist items={it.checklist} />

        <div className="prq-owner">
          <img src={it.ownerImg} alt="" />
          <span><b>{it.owner}</b>{j?.postedAt && <small>{jf.ago(j.postedAt)}</small>}</span>
        </div>
      </div>

      <div className="prq-pnl__acts">
        <div className="prq-pnl__sum">
          <span>{pill[1]}</span>
          <b>{String(it.price).length > 14 ? it.short : it.price}</b>
        </div>
        {sec.length > 0 && <div className={`prq-pnl__sec${sec.length === 1 ? ' is-one' : ''}`}>{sec}</div>}
        {main}
        {open && !busy && !pick && !waitPick && <p className="prq-lock"><Icon name="shield-check" size="xs" /> {t('pro.inv.holdNote')}</p>}
      </div>
    </aside>
  );
}

const resLabel = (t, res) => (res === 'done' ? t('prq.res.done') : res === 'refused' || res === 'withdrawn' ? t('pro.offer.' + res)
  : res === 'expired' ? t('pro.inv.st.expired') : ['declined', 'cancelled', 'declinedByOwner', 'cancelledByMe', 'accepted'].includes(res) ? t('pro.offer.' + res) : t('pro.inv.st.' + res));

/* Archive: by result, newest first, grouped by month, the first few shown */
function Archive({ items, cur, onPick }) {
  const f = useFmt();
  const { t } = f;
  const [kind, setKind] = useState('all');
  const kinds = [...new Set(items.map((it) => it.res))];
  const list = kind === 'all' ? items : items.filter((it) => it.res === kind);
  const more = useShowMore(list, 8);
  const month = (it) => new Intl.DateTimeFormat(f.locale, { month: 'long', year: 'numeric' }).format(new Date((it.from || ymd(new Date(it.ts))) + 'T00:00'));
  const groups = [];
  more.rows.forEach((it) => { const m = month(it); if (!groups.length || groups.at(-1).m !== m) groups.push({ m, rows: [] }); groups.at(-1).rows.push(it); });
  if (!items.length) return <div className="card prq-empty"><Icon name="archive" /><p>{t('prq.archEmpty')}</p></div>;
  return (
    <>
      {kinds.length > 1 && (
        <div className="prq-chips">
          <button type="button" className={kind === 'all' ? 'is-on' : ''} onClick={() => setKind('all')}>{t('rq.all')} <b>{items.length}</b></button>
          {kinds.map((k) => <button key={k} type="button" className={kind === k ? 'is-on' : ''} onClick={() => setKind(k)}>{resLabel(t, k)} <b>{items.filter((it) => it.res === k).length}</b></button>)}
        </div>
      )}
      {groups.map((g) => (
        <section key={g.m} className="prq-month">
          <h3 className="rq-month__head">{g.m}</h3>
          <div className="card prq-arc">
            {g.rows.map((it) => (
              <button key={it.key} type="button" className={`prq-arc__it rqk-${it.svc}${cur?.key === it.key ? ' is-on' : ''}`} onClick={() => onPick(it)}>
                <img src={it.petImg} alt="" />
                <span className="prq-arc__main"><b>{it.pet} {SPECIES_EMOJI[it.species] || ''}</b> <small><i />{f.svcName(it.svc)} · {it.from ? f.dateRange(it.from, it.to || it.from) : ''}</small><small>{it.owner}</small></span>
                <span className={`prq-pill is-${it.res === 'done' ? 'ok' : ['cancelled', 'cancelledByMe'].includes(it.res) ? 'bad' : 'wait'}`}><i />{resLabel(t, it.res)}</span>
                <b className="prq-arc__price">{it.price}</b>
              </button>
            ))}
          </div>
        </section>
      ))}
      <ShowMore more={more} className="btn btn--line btn--sm rq-more" />
    </>
  );
}

/* Owners cancelled these lately: one slim line each, with the reason */
function CancelBanner() {
  const f = useFmt();
  const d = useDash();
  const { t } = f;
  return (
    <div className="prq-cancels">
      {d.cancels.map((x) => (
        <div key={x.id} className="card prq-cancel">
          <Icon name="calendar-x" size="sm" />
          <img src={x.petImg} alt="" />
          <span>
            <b>{t(x.cancelledFrom === 'accepted' ? 'pro.cancel.booking' : 'pro.cancel.request')}: {f.svcName(x.svc)} · {x.pet} · {f.dateRange(x.from, x.to)}</b>
            <small>{x.owner} · {t('pro.cancel.reason')}: {x.cancelReason ? t('dash.cr.' + x.cancelReason) : t('pro.cancel.noReason')}{x.cancelNote ? <> — <q>{x.cancelNote}</q></> : null}</small>
          </span>
          <button type="button" className="btn btn--line btn--xs" onClick={() => { d.go('messages'); d.openConv('m-' + x.id); }}><Icon name="message-circle" size="xs" /> {t('pro.inv.chat')}</button>
          <button type="button" className="btn btn--line btn--xs" onClick={() => d.dismissCancel(x.id)}><Icon name="check" size="xs" /> {t('pro.cancel.ok')}</button>
        </div>
      ))}
    </div>
  );
}
