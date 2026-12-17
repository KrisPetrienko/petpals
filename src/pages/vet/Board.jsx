/* Vet clinic — the day as a board: New → Estimate sent → Booked → At the clinic → Closed.
   Cards are dragged to the next column (or moved with their button); the case opens below the board:
   a new one gets an estimate (sure lines + "if needed" lines → a range) and a few free times. */
import { useEffect, useMemo, useRef, useState } from 'react';
import Icon from '../../components/Icon.jsx';
import { useDash, useFmt } from '../dashboard/shared.jsx';
import { STATUSES, VET_INSURANCE, VET_PLANS, canMarkNoShow, canStartVisit, noAccount, cancelCase, clinicOf, lateCount, markNoShow, noShowFee, declineCase, insuredPet, isOpen, patientPlace, quickName, rangeOf, reaches, sendEstimate, startVisit, useVet, viewForClinic } from '../../lib/vet.js';
import { freeAlternatives, freeTimes, slotLen } from '../groomer/availability.js';
import { SPECIES_EMOJI, hhmm } from '../provider/shared.jsx';
import { ymd } from '../../lib/utils.js';
import CloseModal from './CloseModal.jsx';

const COLS = [['new', 'red'], ['est', 'amber'], ['booked', 'teal'], ['now', 'green'], ['closed', 'lilac']];
const WEEK = 7 * 864e5;
const COL_MAX = 3; // cards shown per column before "+N more"

export function useAgo() {
  const { t } = useFmt();
  return (ts) => {
    const m = Math.max(1, Math.round((Date.now() - ts) / 60e3));
    if (m < 60) return t('vet.ago.min', { n: m });
    if (m < 60 * 24) return t('vet.ago.h', { n: Math.round(m / 60) });
    return t('vet.ago.d', { n: Math.round(m / 1440) });
  };
}
/** "Today 16:30" / "Tue 09:00" */
export function useSlotLabel() {
  const f = useFmt();
  return (iso) => {
    const d = new Date(iso);
    const day = ymd(d) === f.TODAY ? f.t('dash.today') : new Intl.DateTimeFormat(f.locale, { weekday: 'short', day: 'numeric', month: 'short' }).format(d);
    return `${day} ${hhmm(d)}`;
  };
}

export default function Board() {
  const d = useDash();
  const f = useFmt();
  const { t } = f;
  const ago = useAgo();
  const slotLabel = useSlotLabel();
  const id = d.me.id;
  const v = useVet();
  const [sel, setSel] = useState(() => d.vetSel || null); // a visit clicked in the Calendar opens here
  const [flt, setFlt] = useState('all'); // all | urgent | plan
  const [q, setQ] = useState('');
  const [drop, setDrop] = useState(null);
  const [fullCols, setFullCols] = useState([]); // columns opened past the first few cards
  const [closing, setClosing] = useState(null);
  const drag = useRef(null);
  const panelRef = useRef(null);
  const [, tick] = useState(0);
  useEffect(() => { const x = setInterval(() => tick((n) => n + 1), 60e3); return () => clearInterval(x); }, []);

  const onPlan = useMemo(() => new Set((VET_PLANS ? v.contracts : []).filter((k) => k.clinicId === id && k.status === 'active').map((k) => `${k.ownerId || k.owner?.name}|${k.pet?.name}`)), [v, id]);
  const planOf = (c) => onPlan.has(`${c.ownerId || c.owner?.name}|${c.pet?.name}`);
  // my cases + owners' open requests within their radius ("to clinics nearby"), each as I see it (my own answer)
  const mine = v.cases.filter((c) => (c.clinicId === id || reaches(c, id)) && STATUSES.includes(c.status) && (c.status !== 'closed' || Date.now() - (c.final?.at || 0) < WEEK))
    .map((c) => viewForClinic(c, id));
  const norm = (s) => String(s ?? '').toLowerCase();
  const shown = mine.filter((c) => (flt === 'all' || (flt === 'urgent' ? c.urgency === 'today' : planOf(c)))
    && (!q.trim() || [c.pet?.name, c.owner?.name, c.text, c.pet?.breed].map(norm).join(' ').includes(norm(q.trim()))));
  const byCol = (s) => shown.filter((c) => c.status === s).sort((a, b) => (s === 'booked' ? new Date(a.booking.slot) - new Date(b.booking.slot)
    : s === 'new' ? (b.urgency === 'today') - (a.urgency === 'today') || b.createdAt - a.createdAt : (b.final?.at || b.createdAt) - (a.final?.at || a.createdAt)));
  const selected = mine.find((c) => c.id === sel) || mine.find((c) => c.status === 'new') || null;

  const open = (c) => { setSel(c.id); setTimeout(() => panelRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 60); };
  useEffect(() => {
    if (!d.vetSel) return;
    setTimeout(() => panelRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 60);
    d.setVetSel(null);
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  /* moving a card: only to where it can go — the estimate and the bill need their forms */
  function moveTo(c, to) {
    if (!c || c.status === to) return;
    if (c.status === 'new' && to === 'est') { open(c); d.toast(t('vet.b.fillEst')); return; }
    if (c.status === 'booked' && to === 'now' && !canStartVisit(c)) { d.toast(t('vet.b.startDay')); return; }
    if (c.status === 'booked' && to === 'now') { startVisit(c.id); d.toast(t('vet.toast.started', { pet: c.pet.name })); return; }
    if (c.status === 'now' && to === 'closed') { setClosing(c.id); return; }
    d.toast(t('vet.b.noMove'));
  }

  return (
    <section className="dash-view vt vt-bv">
      <div className="dash-head">
        <div>
          <p className="muted" style={{ fontSize: '.875rem' }}>{t('vet.b.sub')}</p>
          <h1 className="dash-h1">{new Intl.DateTimeFormat(f.locale, { weekday: 'long', day: 'numeric', month: 'long' }).format(new Date())}</h1>
        </div>
      </div>

      <div className="vt-tools">
        <label className="vt-search"><Icon name="search" size="sm" /><input value={q} onChange={(e) => setQ(e.target.value)} placeholder={t('vet.b.search')} /></label>
        {[['all', null], ['urgent', 'siren'], ...(VET_PLANS ? [['plan', 'file-signature']] : [])].map(([k, ic]) => (
          <button key={k} type="button" className={`chip${flt === k ? ' is-on' : ''}`} aria-pressed={flt === k} onClick={() => setFlt(k)}>
            {ic && <Icon name={ic} size="xs" />} {t('vet.b.f.' + k)}
          </button>
        ))}
      </div>

      <div className="vt-board">
        {COLS.map(([s, c]) => {
          const all = byCol(s);
          // the first few cards; the rest behind "+N more" (the open case always stays visible)
          // «Новые»: urgent ones always; the usual ones only while there are few — past that one line leads to «Заявки»
          const plain = s === 'new' ? all.filter((x) => x.urgency !== 'today') : [];
          const toReq = s === 'new' && plain.length > COL_MAX ? plain.filter((x) => x.id !== selected?.id) : [];
          const base = toReq.length ? all.filter((x) => !toReq.includes(x)) : all;
          const cut = s !== 'new' && !fullCols.includes(s) && all.length > COL_MAX + 1;
          const list = cut ? all.filter((x, i) => i < COL_MAX || x.id === selected?.id) : base;
          return (
            <div key={s} className={`vt-col vt-col--${c}${drop === s ? ' is-drop' : ''}`}
              onDragOver={(e) => { e.preventDefault(); setDrop(s); }} onDragLeave={() => setDrop((x) => (x === s ? null : x))}
              onDrop={(e) => { e.preventDefault(); setDrop(null); moveTo(mine.find((x) => x.id === drag.current), s); drag.current = null; }}>
              <h4><span className="vt-dot" />{t('vet.col.' + s)}<em>{all.length}</em></h4>
              {list.map((x) => (
                <article key={x.id} draggable className={`vt-tk${selected?.id === x.id ? ' is-on' : ''}${x.urgency === 'today' && ['new', 'est'].includes(x.status) ? ' is-hot' : ''}`}
                  onDragStart={() => { drag.current = x.id; }} onClick={() => open(x)}>
                  <div className="vt-tk__top">
                    <img src={x.pet.img} alt="" />
                    <div><b>{x.pet.name}</b><small>{[x.owner?.name, x.pet.breed].filter(Boolean).join(' · ')}</small></div>
                  </div>
                  {x.followUp && <p className="vt-tk__fu"><Icon name="rotate-ccw" size="xs" /> {t('vet.fu.badge')}</p>}
                  {['new', 'est'].includes(x.status) && x.text && <p className="vt-tk__q">«{x.text}»</p>}
                  <div className="vt-tk__ft">
                    {x.status === 'new' && isOpen(x) && x.km != null && <span className="pill pill--muted vt-tk__near"><Icon name="radar" size="xs" /> {t('vet.b.near', { km: f.num(Math.round(x.km * 10) / 10) })}</span>}
                    {x.status === 'new' && <>{x.urgency === 'today' ? <span className="pill pill--red"><Icon name="siren" size="xs" /> {t('vet.urg.today')}</span> : planOf(x) ? <span className="pill pill--accent">{t('vet.b.plan')}</span> : <span />}<span>{ago(x.createdAt)}</span></>}
                    {x.status === 'est' && <><span className="pill pill--amber">{f.money(rangeOf(x.estimate.lines).lo)}–{f.money(rangeOf(x.estimate.lines).hi)}</span><span>{t('vet.b.waiting')} · {ago(x.estimate.at)}</span></>}
                    {x.status === 'booked' && <><span className="pill pill--teal"><Icon name="clock" size="xs" /> {slotLabel(x.booking.slot)}</span><span>{x.booking.pay === 'online' ? `💳 ${t('vet.b.reserve', { amount: f.money(x.booking.reserve) })}` : `🏥 ${t('vet.pay.clinic')}`}</span></>}
                    {x.status === 'now' && <span className="vt-live"><i />{t('vet.b.inside', { n: Math.max(1, Math.round((Date.now() - x.startedAt) / 60e3)) })}</span>}
                    {x.status === 'closed' && <><span>{f.money(x.final.total)} · {t(x.booking?.pay === 'online' ? 'vet.pay.onlineShort' : 'vet.pay.clinic')}</span>
                      {x.settle?.need && !x.settle?.confirmedAt ? <span className="pill pill--muted">{t('vet.b.awaitOk')}</span> : <span className="pill pill--accent"><Icon name="check" size="xs" /> {t(noAccount(x) ? 'vet.b.paidDesk' : 'vet.b.ok')}</span>}</>}
                  </div>
                  {x.status === 'new' && <button type="button" className="vt-tk__act" onClick={(e) => { e.stopPropagation(); open(x); }}>{t('vet.b.estimate')} →</button>}
                  {canStartVisit(x) && <button type="button" className="vt-tk__act vt-tk__act--soft" onClick={(e) => { e.stopPropagation(); moveTo(x, 'now'); }}>{t('vet.b.start')}</button>}
                  {x.status === 'now' && <button type="button" className="vt-tk__act" onClick={(e) => { e.stopPropagation(); setClosing(x.id); }}>{t('vet.b.close')}</button>}
                </article>
              ))}
              {toReq.length > 0 && (
                <button type="button" className="vt-col__req" onClick={() => d.go('requests')}>
                  <b>{t('vet.b.moreReq', { n: toReq.length })}</b><span>{t('vet.b.toReq')} <Icon name="arrow-right" size="xs" /></span>
                </button>
              )}
              {!list.length && !toReq.length && <p className="vt-col__empty">{t('vet.col.empty.' + s)}</p>}
              {s !== 'new' && all.length > COL_MAX + 1 && (
                <button type="button" className="vt-col__more" onClick={() => setFullCols((c) => (c.includes(s) ? c.filter((k) => k !== s) : [...c, s]))}>
                  {cut ? t('more.show', { n: all.length - list.length }) : t('more.less')} <Icon name={cut ? 'chevron-down' : 'chevron-up'} size="xs" />
                </button>
              )}
            </div>
          );
        })}
      </div>
      <p className="vt-hint"><Icon name="move" size="xs" /> {t('vet.b.hint')}</p>

      <div ref={panelRef}>
        {selected ? <CasePanel key={selected.id} c={selected} onPlan={planOf(selected)} onClose={() => setClosing(selected.id)}
          prev={selected.followUp ? mine.find((x) => x.id === selected.followUp.of) || null : null} onOpen={open}
          history={v.cases.filter((x) => x.id !== selected.id && x.clinicId === id && x.status === 'closed' && x.final && x.pet?.name === selected.pet?.name && (x.ownerId || x.owner?.name) === (selected.ownerId || selected.owner?.name)).sort((a, b) => b.final.at - a.final.at)} />
          : <div className="card card--line vt-empty"><Icon name="inbox" /><p>{t('vet.b.none')}</p></div>}
      </div>
      <CloseModal c={mine.find((x) => x.id === closing) || null} onDone={() => setClosing(null)} />
    </section>
  );
}

/* One case under the board: who, what the owner wrote, and what to do now */
const COL_PILL = { new: 'pill--red', est: 'pill--amber', booked: 'pill--teal', now: 'pill--accent', closed: 'pill--lilac' };

function CasePanel({ c, onPlan, onClose, prev = null, onOpen, history = [] }) {
  const d = useDash();
  const f = useFmt();
  const { t } = f;
  const slotLabel = useSlotLabel();
  const [edit, setEdit] = useState(c.status === 'new');
  const insured = c.ownerId ? insuredPet(c.ownerId, c.pet.name) : false;
  const tel = (p) => 'tel:' + String(p || '').replace(/[^\d+]/g, '');
  const place = patientPlace(c, d.me.id);

  return (
    <div className="card card--line vt-case">
      {/* says plainly what this is: the card of the patient picked on the board */}
      <div className="vt-case__band">
        <span className="vt-case__tag"><Icon name="paw-print" size="sm" /> {t('vet.pc.title')}</span>
        <span className={`pill ${COL_PILL[c.status] || 'pill--muted'}`}>{t('vet.col.' + c.status)}</span>
        <small><Icon name="mouse-pointer-click" size="xs" /> {t('vet.pc.picked')}</small>
      </div>
      <div className="vt-case__who">
        <div className="vt-who vt-who--big">
          <img src={c.pet.img} alt="" />
          <div>
            <h3>{c.pet.name} <span aria-hidden="true">{SPECIES_EMOJI[c.pet.species] || ''}</span></h3>
            <span>{[c.pet.breed, c.pet.age && t('dash.years', { n: Number(c.pet.age) })].filter(Boolean).join(' · ') || '—'}</span>
          </div>
        </div>
        <div className="vt-facts">
          <div><small>{t('vet.pc.owner')}</small><span className="vt-owner-line">{c.owner?.name || '—'}{c.ownerId && !isOpen(c) && !d.isOffline(c.ownerId) && <button type="button" className="btn btn--soft btn--xs" onClick={() => d.messageOwner(c.ownerId)}><Icon name="message-circle" size="xs" /> {t('vet.chat.owner')}</button>}</span></div>
          <div><small>{t('vet.pc.visits')}</small>{history.length || '—'}</div>
          <div className={`vt-facts__wide${c.pet.health ? ' is-note' : ''}`}><small>{t('vet.c.health')}</small>{c.pet.health || '—'}</div>
          <div><small>{t('vet.c.vacc')}</small>{c.pet.vacc ? f.longDate(c.pet.vacc) : '—'}</div>
          {(VET_PLANS || VET_INSURANCE) && <div><small>{t('vet.c.cover')}</small>{[onPlan && t('vet.b.plan'), insured && t('vet.c.insured')].filter(Boolean).join(' · ') || '—'}</div>}
        </div>
        {c.followUp && (
          <div className="vt-fu-box">
            <p><Icon name="rotate-ccw" size="sm" /> <b>{t('vet.fu.recFrom', { date: c.followUp.at ? f.longDate(ymd(new Date(c.followUp.at))) : '' })}</b></p>
            {c.followUp.text && <p className="muted"><small>{t('vet.fu.wasAbout')}</small> «{c.followUp.text}»</p>}
            {c.followUp.note && <p><small className="muted">{t('vet.fu.yourNote')}</small> {c.followUp.note}</p>}
            {prev && <button type="button" className="link-btn" onClick={() => onOpen(prev)}>{t('vet.fu.prevOpen')} →</button>}
          </div>
        )}
        {isOpen(c) && <p className="vt-note vt-note--box"><Icon name="radar" size="sm" /> {t('vet.c.openNote', { km: c.km != null ? f.num(Math.round(c.km * 10) / 10) : '?', n: (c.answers || []).length })}</p>}
        {c.text && <div><p className="dash-label">{t('vet.c.says')}</p><p className="vt-say">{c.text}</p></div>}
        {place && (
          <div className="vt-place">
            <span className="vt-place__ic"><Icon name="map-pin" size="sm" /></span>
            <span className="vt-place__t">
              <small>{t('vet.pl.lives')}</small>
              <b>{place.exact && place.addr ? place.addr : place.city || '—'}{place.exact && place.addr && place.city ? <em> · {place.city}</em> : null}</b>
              <span>{place.km != null ? t(place.exact ? 'vet.pl.km' : 'vet.pl.kmAbout', { km: f.num(place.km) }) : ''}{!place.exact && <> · {t('vet.pl.later')}</>}</span>
            </span>
            {place.route && <a className="btn btn--line btn--xs" href={place.route} target="_blank" rel="noreferrer"><Icon name="navigation" size="xs" /> {t('vet.pl.route')}</a>}
          </div>
        )}
        <div className="vt-hist">
          <p className="dash-label">{t('vet.pc.hist')}</p>
          {history.length ? history.slice(0, 3).map((h) => (
            <div key={h.id} className="vt-hist__row">
              <span className="vt-hist__d">{f.shortDate(ymd(new Date(h.final.at)))}</span>
              <span className="vt-hist__n">{h.final.note || h.text || t('vet.pc.noNote')}</span>
              <b>{f.money(h.final.total)}</b>
            </div>
          )) : <p className="muted vt-hist__none"><Icon name="sparkles" size="xs" /> {t('vet.pc.first')}</p>}
          {history.length > 3 && <small className="muted">{t('vet.pc.more', { n: history.length - 3 })}</small>}
        </div>
        {c.photos?.length > 0 && <div className="vt-photos">{c.photos.map((p, i) => <a key={i} href={p} target="_blank" rel="noreferrer"><img src={p} alt="" /></a>)}</div>}
        <div className="vt-row">
          {c.urgency && <span className={`pill ${c.urgency === 'today' ? 'pill--red' : 'pill--muted'}`}>{t('vet.urg.' + c.urgency)}</span>}
          {c.owner?.phone && <a className="btn btn--line btn--xs" href={tel(c.owner.phone)}><Icon name="phone" size="xs" /> {c.owner.phone}</a>}
        </div>
      </div>

      <div className="vt-case__act">
        {(c.status === 'new' || (c.status === 'est' && edit)) && <EstimateForm c={c} onSent={() => setEdit(false)} />}
        {c.status === 'est' && !edit && (
          <div className="vt-stack">
            <p className="dash-label">{t('vet.c.sent', { ago: '' })}</p>
            <EstLines lines={c.estimate.lines} />
            <div className="vt-row">{c.estimate.slotMode === 'free3' ? <span className="pill pill--teal"><Icon name="calendar-range" size="xs" /> {t('vet.e.free3')}</span> : c.estimate.slots.map((s) => <span key={s} className="pill pill--teal">{slotLabel(s)}</span>)}</div>
            <p className="vt-note"><Icon name="hourglass" size="sm" /> {t('vet.c.waitOwner', { name: c.owner?.name || '' })}</p>
            <button type="button" className="btn btn--line btn--sm" onClick={() => setEdit(true)}><Icon name="pencil" size="sm" /> {t('vet.c.editEst')}</button>
          </div>
        )}
        {c.status === 'booked' && (
          <div className="vt-stack">
            <p className="dash-label">{t('vet.c.booked')}</p>
            <div className="vt-big">{slotLabel(c.booking.slot)}</div>
            <p className="vt-note"><Icon name={c.booking.pay === 'online' ? 'credit-card' : 'store'} size="sm" />
              {c.booking.pay === 'online' ? t('vet.c.payOnline', { amount: f.money(c.booking.reserve) }) : t('vet.c.payClinic')}</p>
            <EstLines lines={c.estimate.lines} />
            {lateCount(c.ownerId) > 0 && <p className="vt-note is-warn"><Icon name="alert-triangle" size="sm" /> {t('vet.nc.history', { n: lateCount(c.ownerId) })}</p>}
            {!canStartVisit(c) && <p className="vt-note"><Icon name="info" size="sm" /> {t('vet.b.startDay')}</p>}
            {canMarkNoShow(c) && <p className="vt-note"><Icon name="user-x" size="sm" /> {c.booking.pay === 'online' ? t('vet.nc.noShowQ', { fee: f.money(noShowFee(c)) }) : t('vet.nc.noShowQClinic')}</p>}
            <div className="vt-row">
              <button type="button" className="btn btn--primary btn--sm" disabled={!canStartVisit(c)} title={canStartVisit(c) ? undefined : t('vet.b.startDay')} onClick={() => { startVisit(c.id); d.toast(t('vet.toast.started', { pet: c.pet.name })); }}><Icon name="play" size="sm" /> {t('vet.b.start')}</button>
              {canMarkNoShow(c) && <button type="button" className="btn btn--soft btn--sm" onClick={() => { markNoShow(c.id); d.toast(t('vet.nc.noShowDone', { pet: c.pet.name })); }}><Icon name="user-x" size="sm" /> {t('vet.nc.noShow')}</button>}
              <button type="button" className="btn btn--line btn--sm" title={c.booking.pay === 'online' ? t('vet.nc.clinicCancelHint') : undefined} onClick={() => { cancelCase(c.id, 'clinic'); d.toast(t('vet.toast.cancelled', { pet: c.pet.name })); }}>{t('vet.c.cancel')}</button>
            </div>
          </div>
        )}
        {c.status === 'now' && (
          <div className="vt-stack">
            <p className="dash-label">{t('vet.col.now')}</p>
            <span className="vt-live"><i />{t('vet.b.inside', { n: Math.max(1, Math.round((Date.now() - c.startedAt) / 60e3)) })}</span>
            <EstLines lines={c.estimate.lines} />
            <button type="button" className="btn btn--primary" onClick={onClose}><Icon name="check-check" size="sm" /> {t('vet.b.close')}</button>
          </div>
        )}
        {c.status === 'closed' && (
          <div className="vt-stack">
            <p className="dash-label">{t('vet.c.bill')}</p>
            <EstLines lines={c.final.lines} />
            <div className="vt-sum"><span>{t('vet.cl.total')}</span><b>{f.money(c.final.total)}</b></div>
            <p className="vt-note"><Icon name="info" size="sm" />
              {c.settle.need && !c.settle.confirmedAt ? t(c.booking?.pay === 'online' ? 'vet.c.awaitExtra' : 'vet.c.awaitClinic', { name: c.owner?.name || '', amount: f.money(c.booking?.pay === 'online' ? c.settle.extra : c.final.total) })
                : t('vet.c.settled', { fee: f.money2(c.settle.fee) })}</p>
            {c.rating && <p className="vt-note"><span className="vt-stars">{'★'.repeat(c.rating)}</span> {t('vet.c.rated')}</p>}
          </div>
        )}
      </div>
    </div>
  );
}

export function EstLines({ lines }) {
  const f = useFmt();
  return (
    <div className="vt-lines">
      {lines.map((l, i) => <div key={i} className={l.maybe ? 'is-maybe' : ''}><span>{l.name}{l.maybe && <em> · {f.t('vet.e.ifNeeded')}</em>}</span><b>{f.money(l.price)}</b></div>)}
    </div>
  );
}

/* The estimate: lines from the clinic's quick list or typed, "if needed" ones make the range; up to 3 free times */
function EstimateForm({ c, onSent }) {
  const d = useDash();
  const f = useFmt();
  const { t } = f;
  const slotLabel = useSlotLabel();
  const clinic = clinicOf(d.me.id);
  const quick = clinic.quick.map((x) => ({ ...x, name: quickName(t, x) }));
  const [lines, setLines] = useState(() => c.estimate?.lines?.map((l) => ({ ...l })) || [quick[0]].filter(Boolean).map(({ name, price }) => ({ name, price, maybe: false })));
  const [slots, setSlots] = useState(() => (c.estimate?.slots || []).filter((s) => new Date(s) > new Date()));
  // how the owner gets times: any free time in my next 3 working days, or the days and times I pick (even weeks ahead)
  const [mode, setMode] = useState(c.estimate?.slotMode || (c.urgency === 'none' ? 'pick' : 'free3'));
  const [day, setDay] = useState(() => ymd(new Date()));
  const free3 = useMemo(() => freeAlternatives(d.me.id, 'vet', ymd(new Date()), slotLen('vet'), null, { days: 3, look: 21, max: 40 }), [d.me.id]);
  const dayTimes = useMemo(() => freeTimes(d.me.id, day, 'vet').map((x) => (x.start || x)).filter((x) => x > new Date()), [d.me.id, day]);
  const [note, setNote] = useState(c.estimate?.note || '');
  const [own, setOwn] = useState({ name: '', price: '', maybe: false });
  const [declining, setDeclining] = useState(false);
  const [why, setWhy] = useState('');
  const [err, setErr] = useState('');
  const { lo, hi } = rangeOf(lines);
  const scale = Math.max(hi, 120) * 1.15;
  const has = (name) => lines.some((l) => l.name === name);
  const toggleQuick = (x) => setLines((ls) => (has(x.name) ? ls.filter((l) => l.name !== x.name) : [...ls, { name: x.name, price: x.price, maybe: !!x.maybe }]));
  const toggleSlot = (iso) => setSlots((ss) => (ss.includes(iso) ? ss.filter((s) => s !== iso) : ss.length >= 3 ? ss : [...ss, iso]));

  function addOwn() {
    if (!own.name.trim() || !(Number(own.price) > 0)) { setErr(t('vet.e.ownErr')); return; }
    setLines((ls) => [...ls, { name: own.name.trim(), price: Number(own.price), maybe: own.maybe }]);
    setOwn({ name: '', price: '', maybe: false }); setErr('');
  }
  function send() {
    if (!lines.length) { setErr(t('vet.e.noLines')); return; }
    if (mode === 'pick' && !slots.length) { setErr(t('vet.e.noSlots')); return; }
    if (mode === 'free3' && !free3.length) { setErr(t('vet.e.noFree')); return; }
    sendEstimate(c.id, { lines, slots: slots.slice().sort(), slotMode: mode, note }, d.me.id);
    d.toast(t('vet.toast.estSent', { name: c.owner?.name || '' }));
    onSent();
  }
  if (declining) {
    return (
      <div className="vt-stack">
        <p className="dash-label">{t('vet.e.declineT')}</p>
        <textarea className="vt-area" rows={3} value={why} onChange={(e) => setWhy(e.target.value)} placeholder={t('vet.e.declinePh')} />
        <div className="vt-row">
          <button type="button" className="btn btn--line btn--sm" onClick={() => setDeclining(false)}>{t('vet.back')}</button>
          <button type="button" className="btn btn--primary btn--sm" disabled={!why.trim()} onClick={() => { declineCase(c.id, why, d.me.id); d.toast(t('vet.toast.declined', { name: c.owner?.name || '' })); }}>{t('vet.e.declineGo')}</button>
        </div>
      </div>
    );
  }
  return (
    <div className="vt-stack">
      <p className="dash-label">{t('vet.e.title')}</p>
      <div className="vt-meter" aria-hidden="true">
        <span className="vt-meter__opt" style={{ width: `${Math.max(12, (hi / scale) * 100)}%` }} />
        <span className="vt-meter__sure" style={{ width: `${Math.max(12, (lo / scale) * 100)}%` }} />
        <b>{f.money(lo)}</b><small>{hi > lo ? t('vet.e.upTo', { amount: f.money(hi) }) : t('vet.e.exact')}</small>
      </div>
      <div className="vt-lines vt-lines--edit">
        {lines.map((l, i) => (
          <div key={i} className={l.maybe ? 'is-maybe' : ''}>
            <span>{l.name}</span>
            <button type="button" className={`vt-maybe${l.maybe ? ' is-on' : ''}`} onClick={() => setLines((ls) => ls.map((x, k) => (k === i ? { ...x, maybe: !x.maybe } : x)))}>{t('vet.e.ifNeeded')}</button>
            <b>{f.money(l.price)}</b>
            <button type="button" className="icon-btn icon-btn--plain icon-btn--sm" aria-label={t('vet.e.remove')} onClick={() => setLines((ls) => ls.filter((_, k) => k !== i))}><Icon name="x" size="xs" /></button>
          </div>
        ))}
      </div>
      <div className="vt-row">
        {quick.filter((x) => !has(x.name)).map((x) => <button key={x.name} type="button" className={`chip chip--sm${x.maybe ? ' chip--dash' : ''}`} onClick={() => toggleQuick(x)}>+ {x.name} {f.money(x.price)}</button>)}
      </div>
      <div className="vt-own">
        <input value={own.name} onChange={(e) => setOwn({ ...own, name: e.target.value })} placeholder={t('vet.e.ownName')} />
        <input value={own.price} inputMode="decimal" onChange={(e) => setOwn({ ...own, price: e.target.value.replace(/[^\d.,]/g, '').replace(',', '.') })} placeholder="€" />
        <label><input type="checkbox" checked={own.maybe} onChange={(e) => setOwn({ ...own, maybe: e.target.checked })} /> {t('vet.e.ifNeeded')}</label>
        <button type="button" className="btn btn--soft btn--xs" onClick={addOwn}><Icon name="plus" size="xs" /> {t('vet.e.add')}</button>
      </div>
      <p className="dash-label">{t('vet.e.timesT')}</p>
      <div className="vt-mode" role="radiogroup">
        <button type="button" role="radio" aria-checked={mode === 'free3'} className={mode === 'free3' ? 'is-on' : ''} onClick={() => setMode('free3')}>
          <b><Icon name="calendar-range" size="sm" /> {t('vet.e.free3')}</b><small>{t('vet.e.free3D')}</small></button>
        <button type="button" role="radio" aria-checked={mode === 'pick'} className={mode === 'pick' ? 'is-on' : ''} onClick={() => setMode('pick')}>
          <b><Icon name="calendar-clock" size="sm" /> {t('vet.e.pick')}</b><small>{t('vet.e.pickD')}</small></button>
      </div>
      {mode === 'free3' && (free3.length ? (
        <div className="vt-free3">
          {free3.map((x) => <div key={x.iso}><small>{x.iso === f.TODAY ? t('dash.today') : f.longDate(x.iso)}</small><span>{t('vet.e.freeN', { n: x.times.length, from: hhmm(x.times[0].start), to: hhmm(x.times[x.times.length - 1].start) })}</span></div>)}
        </div>
      ) : <p className="vt-note"><Icon name="calendar-x" size="sm" /> {t('vet.e.noFree')}</p>)}
      {mode === 'pick' && <>
        <div className="vt-row vt-dayrow">
          <label className="vt-date"><Icon name="calendar-days" size="sm" /><input type="date" min={ymd(new Date())} value={day} onChange={(e) => e.target.value && setDay(e.target.value)} /></label>
          {[0, 1, 2, 7, 14, 21].map((n) => { const x = new Date(); x.setDate(x.getDate() + n); const iso = ymd(x); return <button key={n} type="button" className={`chip chip--sm${day === iso ? ' is-on' : ''}`} aria-pressed={day === iso} onClick={() => setDay(iso)}>{n === 0 ? t('dash.today') : n < 7 ? new Intl.DateTimeFormat(f.locale, { weekday: 'short', day: 'numeric' }).format(x) : t('vet.e.inWeeks', { n: n / 7 })}</button>; })}
        </div>
        <div className="vt-slots">
          <small>{day === f.TODAY ? t('dash.today') : f.longDate(day)}</small>
          {dayTimes.length ? <div className="vt-row">{dayTimes.map((x) => { const k = x.toISOString(); return <button key={k} type="button" className={`chip chip--sm${slots.includes(k) ? ' is-on' : ''}`} aria-pressed={slots.includes(k)} onClick={() => toggleSlot(k)}>{hhmm(x)}</button>; })}</div>
            : <p className="vt-note"><Icon name="calendar-x" size="sm" /> {t('vet.e.dayFull')}</p>}
        </div>
        <p className="dash-label" style={{ margin: 0 }}>{t('vet.e.times', { n: slots.length })}</p>
        {slots.length > 0 && <div className="vt-row">{slots.slice().sort().map((k) => <button key={k} type="button" className="pill pill--teal vt-pickd" onClick={() => toggleSlot(k)}>{slotLabel(k)} <Icon name="x" size="xs" /></button>)}</div>}
      </>}
      <textarea className="vt-area" rows={2} value={note} onChange={(e) => setNote(e.target.value)} placeholder={t('vet.e.notePh')} />
      {err && <p className="vt-err">{err}</p>}
      <div className="vt-sum">
        <span><b>{hi > lo ? `${f.money(lo)}–${f.money(hi)}` : f.money(lo)}</b><small>{t('vet.e.ownerSees')}</small></span>
        <span className="vt-row">
          {c.status === 'new' && <button type="button" className="btn btn--line btn--sm" onClick={() => setDeclining(true)}>{t('vet.e.decline')}</button>}
          <button type="button" className="btn btn--primary btn--sm" onClick={send}><Icon name="send" size="sm" /> {t('vet.e.send')}</button>
        </span>
      </div>
    </div>
  );
}
