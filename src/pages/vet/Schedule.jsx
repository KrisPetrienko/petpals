/* Clinic «Расписание» (replaces the month Calendar for vet clinics): a week grid — days are columns, hours are rows.
   Working hours are visible (outside them is hatched), closed dates are hatched whole, visits sit at their time,
   a red line marks now. Hovering shows the time under the cursor («＋ 15:30» + a guide line across the week + the time
   on the axis). Clicking a visit opens its card on the right (start / close / message / open on the board);
   clicking free time shows that day there (hours, free time, make it a day off).
   Visits = lib/vet.js cases with a booking (booked / now / closed) + old vetVisit bookings from owners' requests. */
import { useEffect, useMemo, useRef, useState } from 'react';
import Icon from '../../components/Icon.jsx';
import { flagError, isPhone, phoneHit, phoneInput, ymd } from '../../lib/utils.js';
import { bookManual, canMarkNoShow, canStartVisit, markNoShow, rangeOf, startVisit, useVet } from '../../lib/vet.js';
import Modal from '../../components/Modal.jsx';
import { clinicClients } from './Clients.jsx';
import { useDash, useFmt } from '../dashboard/shared.jsx';
import { capFirst, hhmm, ownerOf, weekStart } from '../provider/shared.jsx';
import { slotFree, slotLen } from '../groomer/availability.js';
import { dayHours, toMin } from '../groomer/hours.js';
import CloseModal from './CloseModal.jsx';

const PX = 56; // px per hour
const STEP = 30; // minutes the cursor snaps to (one appointment)
const addDays = (d, n) => { const x = new Date(d); x.setDate(x.getDate() + n); return x; };
const minOf = (d) => d.getHours() * 60 + d.getMinutes();
const hm = (min) => `${String(Math.floor(min / 60)).padStart(2, '0')}:${String(min % 60).padStart(2, '0')}`;

export default function Schedule() {
  const f = useFmt();
  const d = useDash();
  const { t } = f;
  const vet = useVet();
  const len = slotLen('vet');
  const [now, setNow] = useState(() => new Date());
  useEffect(() => { const id = setInterval(() => setNow(new Date()), 60e3); return () => clearInterval(id); }, []);
  const [start, setStart] = useState(() => weekStart(new Date(d.calDay + 'T00:00')));
  const days = Array.from({ length: 7 }, (_, i) => addDays(start, i));
  const todayIso = ymd(now);
  const [pick, setPick] = useState(null); // { visit: id } | { free: { iso, min } }
  const [closing, setClosing] = useState(null);
  const [booking, setBooking] = useState(null); // «Записать клиента»: { iso, min } (a free time picked) or {}

  /* every visit of the week: { id, kind: 'case' | 'bk', start, end, status, pet, owner, text, c?, b? } */
  const visits = useMemo(() => {
    const from = start.getTime(), to = addDays(start, 7).getTime();
    const cases = vet.cases.filter((c) => c.clinicId === d.uid && ['booked', 'now', 'closed'].includes(c.status) && c.booking?.slot)
      .map((c) => { const s = new Date(c.booking.slot); return { id: 'c-' + c.id, kind: 'case', start: s, end: new Date(s.getTime() + len * 60e3), status: c.status, pet: c.pet, owner: c.owner, text: c.text, c }; });
    const bks = d.bookings.filter((b) => b.svc === 'vetVisit' && ['upcoming', 'active', 'done'].includes(b.status))
      .map((b) => ({ id: 'b-' + b.id, kind: 'bk', start: b.start, end: new Date(b.start.getTime() + len * 60e3), status: b.status === 'done' ? 'closed' : b.status === 'active' ? 'now' : 'booked', pet: { name: b.pet, img: b.petImg }, owner: ownerOf(b.owner), text: b.notes || '', b }));
    return [...cases, ...bks].filter((v) => v.start.getTime() >= from && v.start.getTime() < to).sort((a, b) => a.start - b.start);
  }, [vet, d.bookings, d.uid, start, len]);

  // the first time: the visit going on now, else the next one this week
  useEffect(() => {
    if (pick) return;
    const v = visits.find((x) => x.status === 'now') || visits.find((x) => x.status === 'booked' && x.end > now);
    if (v) setPick({ visit: v.id });
  }, [visits]); // eslint-disable-line react-hooks/exhaustive-deps

  const info = days.map((day) => {
    const iso = ymd(day);
    const h = dayHours(d.hours, day);
    const off = d.blocked.includes(iso);
    const open = h?.on && !off ? [toMin(h.from), toMin(h.to)] : null;
    const mine = visits.filter((v) => ymd(v.start) === iso);
    const past = iso < todayIso;
    let free = 0;
    if (open && !past) {
      const from = iso === todayIso ? Math.max(open[0], Math.ceil(minOf(now) / STEP) * STEP) : open[0];
      for (let m = from; m + STEP <= open[1]; m += STEP) if (!mine.some((v) => v.status !== 'closed' && m < minOf(v.end) && m + STEP > minOf(v.start))) free += STEP;
    }
    return { day, iso, h, off, open, mine, past, free };
  });
  // hours shown: from the earliest opening to the latest closing of the week (8–18 when the clinic is closed all week)
  const opens = info.filter((x) => x.open);
  const H0 = Math.floor(Math.min(...opens.map((x) => x.open[0]), ...visits.map((v) => minOf(v.start)), opens.length ? Infinity : 480) / 60) * 60;
  const H1 = Math.ceil(Math.max(...opens.map((x) => x.open[1]), ...visits.map((v) => minOf(v.end)), opens.length ? 0 : 1080) / 60) * 60;
  const H = ((H1 - H0) / 60) * PX;
  const y = (min) => ((min - H0) / 60) * PX;

  /* the cursor: «＋ 15:30» in the column, a guide line across the week, the time on the axis */
  const bodyRef = useRef(null);
  const [hover, setHover] = useState(null); // { col, min, ok }
  const canBook = (x, min) => !!x.open && !x.past && min >= x.open[0] && min + STEP <= x.open[1]
    && !(x.iso === todayIso && min + STEP <= minOf(now))
    && !x.mine.some((v) => v.status !== 'closed' && min < minOf(v.end) && min + STEP > minOf(v.start));
  const minAt = (e) => { const r = e.currentTarget.getBoundingClientRect(); return H0 + Math.floor(((e.clientY - r.top) / PX) * 60 / STEP) * STEP; };

  const picked = pick?.visit ? visits.find((v) => v.id === pick.visit) : null;
  const shift = (n) => { setStart((s) => addDays(s, n * 7)); setPick(null); };
  const label = f.dateRange(ymd(days[0]), ymd(days[6]));

  return (
    <section className="dash-view vs">
      <div className="dash-head">
        <div><h1 className="dash-h1">{t('vet.nav.calendar')}</h1><p className="dash-lead">{t('vet.sch.lead')}</p></div>
        <div className="pro-head-actions">
          <button type="button" className="btn btn--soft btn--lg" onClick={d.openHours}><Icon name="clock" size="sm" /> {t('gr.hours.title')}</button>
          <button type="button" className="btn btn--soft btn--lg" onClick={d.openClose}><Icon name="calendar-x" size="sm" /> {t('pro.closeDates')}</button>
          <button type="button" className="btn btn--primary btn--lg" onClick={() => setBooking(pick?.free?.min != null ? pick.free : {})}><Icon name="plus" size="sm" /> {t('vet.mb.btn')}</button>
        </div>
      </div>

      <div className="vs-nav">
        <button type="button" className="icon-btn" aria-label={t('vet.sch.prev')} onClick={() => shift(-1)}><Icon name="chevron-left" /></button>
        <h2>{label}</h2>
        <button type="button" className="btn btn--line btn--sm" onClick={() => { setStart(weekStart(new Date())); setPick(null); }}>{t('pro.cal.today')}</button>
        <button type="button" className="icon-btn" aria-label={t('vet.sch.next')} onClick={() => shift(1)}><Icon name="chevron-right" /></button>
      </div>

      <div className="vs-layout">
        <div className="card card--line vs-grid">
          <div className="vs-scroll">
            <div className="vs-head">
              <span />
              {info.map((x) => {
                const total = x.open ? x.open[1] - x.open[0] : 0;
                return (
                  <button key={x.iso} type="button" className={`vs-dh${x.iso === todayIso ? ' is-today' : ''}${x.past ? ' is-past' : ''}`}
                    onClick={() => setPick({ free: { iso: x.iso, min: null } })}>
                    <b><span>{new Intl.DateTimeFormat(f.locale, { weekday: 'short' }).format(x.day)}</span><em>{x.day.getDate()}</em></b>
                    <small>{x.off ? t('vet.sch.off') : x.open ? `${hm(x.open[0])}–${hm(x.open[1])}` : t('vet.sch.closed')}{x.mine.length ? ' · ' + t('vet.sch.visits', { n: x.mine.length }) : ''}</small>
                    {x.open && <small>{x.past ? t('vet.sch.past') : <>{t('vet.sch.free')} <i>{durLabel(t, x.free)}</i></>}</small>}
                    {x.open && !x.past && <span className="vs-load"><i style={{ width: `${Math.max(4, (1 - x.free / total) * 100)}%` }} /></span>}
                  </button>
                );
              })}
            </div>
            <div className="vs-body" ref={bodyRef} style={{ height: H }}>
              <div className="vs-axis">
                {Array.from({ length: (H1 - H0) / 60 + 1 }, (_, i) => <span key={i} style={{ top: i * PX }}>{hm(H0 + i * 60)}</span>)}
                {hover && <span className="vs-axis__cur" style={{ top: y(hover.min) }}>{hm(hover.min)}</span>}
              </div>
              {info.map((x, col) => (
                <div key={x.iso} className="vs-col"
                  onMouseMove={(e) => { if (e.target.closest('.vs-ev')) { setHover(null); return; } const min = minAt(e); setHover({ col, min, ok: canBook(x, min) }); }}
                  onMouseLeave={() => setHover(null)}
                  onClick={(e) => { if (e.target.closest('.vs-ev')) return; const min = minAt(e); setPick({ free: { iso: x.iso, min: canBook(x, min) ? min : null } }); }}>
                  {Array.from({ length: ((H1 - H0) / 60) * 2 - 1 }, (_, i) => <i key={i} className={`vs-hl${i % 2 ? '' : ' is-half'}`} style={{ top: (i + 1) * PX / 2 }} />)}
                  {!x.open && <div className="vs-shut" style={{ top: 0, bottom: 0 }}>{x.off && <span>{t('vet.sch.off')}</span>}</div>}
                  {x.open && x.open[0] > H0 && <div className="vs-shut" style={{ top: 0, height: y(x.open[0]) }} />}
                  {x.open && x.open[1] < H1 && <div className="vs-shut" style={{ top: y(x.open[1]), bottom: 0 }} />}
                  {x.past && <div className="vs-gone" style={{ top: 0, bottom: 0 }} />}
                  {x.iso === todayIso && <div className="vs-gone" style={{ top: 0, height: Math.max(0, y(minOf(now))) }} />}
                  {x.mine.map((v) => {
                    const h = Math.max(18, y(minOf(v.end)) - y(minOf(v.start)) - 2);
                    return (
                      <button key={v.id} type="button" className={`vs-ev is-${v.status}${h < 34 ? ' is-short' : ''}${pick?.visit === v.id ? ' is-picked' : ''}`}
                        style={{ top: y(minOf(v.start)) + 1, height: h }} onClick={() => setPick({ visit: v.id })}
                        title={`${hhmm(v.start)}–${hhmm(v.end)} · ${v.pet?.name} · ${v.owner?.name || ''}`}>
                        <b>{hhmm(v.start)} {v.pet?.name}</b>
                        <small>{v.text || v.owner?.name}</small>
                      </button>
                    );
                  })}
                  {x.iso === todayIso && minOf(now) >= H0 && minOf(now) <= H1 && <div className="vs-now" style={{ top: y(minOf(now)) }} />}
                  {hover?.col === col && hover.ok && <div className="vs-ghost" style={{ top: y(hover.min) + 1, height: STEP / 60 * PX - 2 }}>＋ {hm(hover.min)}</div>}
                  {pick?.free?.iso === x.iso && pick.free.min != null && <div className="vs-ghost is-sel" style={{ top: y(pick.free.min) + 1, height: STEP / 60 * PX - 2 }}>{hm(pick.free.min)}</div>}
                </div>
              ))}
              {hover && <div className="vs-guide" style={{ top: y(hover.min) }} />}
            </div>
          </div>
          <div className="pro-legend vs-legend">
            {['booked', 'now', 'closed'].map((st) => <span key={st}><i style={{ background: `var(--vt-${st})` }} />{t('vet.col.' + st)}</span>)}
            <span><i className="vs-legend__off" />{t('vet.sch.shut')}</span>
            <span><i style={{ background: 'var(--destructive, oklch(0.65 0.2 25))' }} />{t('vet.sch.now')}</span>
          </div>
        </div>

        <aside className="card card--line vs-panel">
          {picked ? <VisitCard v={picked} onClose={() => setClosing(picked.c.id)} />
            : pick?.free ? <FreeCard x={info.find((i) => i.iso === pick.free.iso) || null} iso={pick.free.iso} min={pick.free.min} onBook={() => setBooking(pick.free)} />
            : <p className="vs-empty"><Icon name="mouse-pointer-click" size="sm" /> {t('vet.sch.pick')}</p>}
        </aside>
      </div>
      <CloseModal c={closing ? vet.cases.find((c) => c.id === closing) || null : null} onDone={() => setClosing(null)} />
      <ManualBook at={booking} onDone={(c) => { setBooking(null); if (c) { setStart(weekStart(new Date(c.booking.slot))); setPick({ visit: 'c-' + c.id }); } }} />
    </section>
  );
}

function durLabel(t, min) {
  const h = Math.floor(min / 60), m = min % 60;
  return h && m ? t('vet.sch.hm', { h, m }) : h ? t('vet.sch.h', { h }) : t('vet.sch.m', { m });
}

/* The right card for a visit: who, what, when, money + what can be done now */
function VisitCard({ v, onClose }) {
  const f = useFmt();
  const d = useDash();
  const { t } = f;
  const c = v.c;
  const est = c?.estimate?.lines?.length ? rangeOf(c.estimate.lines) : null;
  const when = capFirst(new Intl.DateTimeFormat(f.locale, { weekday: 'short', day: 'numeric', month: 'short' }).format(v.start)) + ', ' + hhmm(v.start) + '–' + hhmm(v.end);
  return (
    <div className="vs-card">
      <p className="vs-card__band"><span>{t('vet.sch.visit')}</span><span className={`vs-pill is-${v.status}`}>{t('vet.col.' + v.status)}</span></p>
      <div className="vs-card__who">
        {v.pet?.img ? <img src={v.pet.img} alt="" /> : <span className="vs-card__ph"><Icon name="paw-print" /></span>}
        <div><b>{v.pet?.name}</b><small>{[v.pet?.breed, v.pet?.age && t('dash.years', { n: Number(v.pet.age) })].filter(Boolean).join(' · ') || when}</small></div>
      </div>
      {v.text && <q className="vs-card__q">{v.text}</q>}
      <dl className="vs-kv">
        <div><dt>{t('vet.sch.when')}</dt><dd>{when}</dd></div>
        <div><dt>{t('vet.pc.owner')}</dt><dd>{v.owner?.name || '—'}</dd></div>
        {c?.booking && <div><dt>{t('vet.sch.pay')}</dt><dd>{c.booking.pay === 'online' ? t('vet.sch.payOnline', { amount: f.money(c.booking.reserve || 0) }) : t('vet.sch.payClinic')}</dd></div>}
        {c?.final ? <div><dt>{t('vet.cl.total')}</dt><dd>{f.money(c.final.total)}</dd></div>
          : est && <div><dt>{t('vet.sch.est')}</dt><dd>{est.lo === est.hi ? f.money(est.hi) : `${f.money(est.lo)}–${f.money(est.hi)}`}</dd></div>}
        {v.status === 'now' && c?.startedAt && <div><dt>{t('vet.col.now')}</dt><dd>{t('vet.b.inside', { n: Math.max(1, Math.round((Date.now() - c.startedAt) / 60e3)) })}</dd></div>}
      </dl>
      {c && v.status === 'booked' && !canStartVisit(c) && <p className="muted vs-card__hint"><Icon name="info" size="xs" /> {t('vet.b.startDay')}</p>}
      <div className="vs-card__acts">
        {c && v.status === 'booked' && <button type="button" className="btn btn--primary btn--sm" disabled={!canStartVisit(c)} title={canStartVisit(c) ? undefined : t('vet.b.startDay')} onClick={() => { startVisit(c.id); d.toast(t('vet.toast.started', { pet: c.pet.name })); }}><Icon name="play" size="sm" /> {t('vet.b.start')}</button>}
        {c && canMarkNoShow(c) && <button type="button" className="btn btn--soft btn--sm" onClick={() => { markNoShow(c.id); d.toast(t('vet.nc.noShowDone', { pet: c.pet.name })); }}><Icon name="user-x" size="sm" /> {t('vet.nc.noShow')}</button>}
        {c && v.status === 'now' && <button type="button" className="btn btn--primary btn--sm" onClick={onClose}><Icon name="check-check" size="sm" /> {t('vet.b.close')}</button>}
        {c?.ownerId && !d.isOffline(c.ownerId) && <button type="button" className="btn btn--line btn--sm" onClick={() => d.messageOwner(c.ownerId)}><Icon name="message-circle" size="sm" /> {t('vet.chat.owner')}</button>}
        {v.b && <button type="button" className="btn btn--line btn--sm" onClick={() => d.messageOwner(v.b.owner, v.b.id)}><Icon name="message-circle" size="sm" /> {t('vet.chat.owner')}</button>}
        {c && <button type="button" className="btn btn--line btn--sm" onClick={() => d.openVetCase(c.id)}><Icon name="kanban" size="sm" /> {t('vet.cal.open')}</button>}
      </div>
    </div>
  );
}

/* The right card for free time / a day: its hours, what is free, close or open the day */
function FreeCard({ x, iso, min, onBook }) {
  const f = useFmt();
  const d = useDash();
  const { t } = f;
  if (!x) return null;
  const day = capFirst(new Intl.DateTimeFormat(f.locale, { weekday: 'long', day: 'numeric', month: 'long' }).format(x.day));
  return (
    <div className="vs-card">
      <p className="vs-card__band"><span>{min != null ? t('vet.sch.freeT') : t('vet.sch.day')}</span>{min != null && <span className="vs-pill is-free">{t('vet.sch.freeShort')}</span>}</p>
      <h3 className="vs-card__h">{day}{min != null ? ' · ' + hm(min) : ''}</h3>
      <dl className="vs-kv">
        <div><dt>{t('vet.sch.hours')}</dt><dd>{x.off ? t('vet.sch.off') : x.open ? `${hm(x.open[0])}–${hm(x.open[1])}` : t('vet.sch.closed')}</dd></div>
        <div><dt>{t('vet.sch.visitsL')}</dt><dd>{x.mine.length}</dd></div>
        {x.open && !x.past && <div><dt>{t('vet.sch.freeL')}</dt><dd className="is-free">{durLabel(t, x.free)}</dd></div>}
      </dl>
      {min != null && <p className="vs-card__note"><Icon name="info" size="sm" /> {t('vet.sch.howBook')}</p>}
      {min != null && <button type="button" className="btn btn--primary btn--sm vs-card__book" onClick={onBook}><Icon name="calendar-plus" size="sm" /> {t('vet.mb.btnAt', { time: hm(min) })}</button>}
      {!x.past && (
        <div className="vs-card__acts">
          <button type="button" className={`btn btn--sm ${x.off ? 'btn--primary' : 'btn--line'}`} onClick={() => d.toggleDay(iso, day)}>
            <Icon name={x.off ? 'calendar-check' : 'calendar-x'} size="sm" /> {t(x.off ? 'pro.cal.markOn' : 'pro.cal.markOff')}
          </button>
          <button type="button" className="btn btn--line btn--sm" onClick={d.openHours}><Icon name="clock" size="sm" /> {t('gr.hours.title')}</button>
        </div>
      )}
    </div>
  );
}

/* «Записать клиента»: the clinic books a visit itself (a call, someone at the desk). The phone finds a client the clinic
   already has (their name and pets come in, the visit joins their card); else a new client without an account.
   The time must be free in «Записи» and still ahead. */
const EMPTY = { owner: '', phone: '', address: '', pet: '', species: 'dog', breed: '', text: '' };
/* at: { iso, min } a free time picked · { client, pet } from «Клиенты» (that client and pet filled in, the owner can't be swapped)
   · { walkIn: true } «Добавить клиента»: someone came to the desk with their pet — «Сейчас» starts the visit at once
     (on the board as «На приёме», no free-slot check: they are already here), «На время» books a time as usual · {} */
export function ManualBook({ at, onDone }) {
  const f = useFmt();
  const d = useDash();
  const { t } = f;
  const vet = useVet();
  const open = !!at;
  const [v, setV] = useState(EMPTY);
  const [date, setDate] = useState(ymd(new Date()));
  const [time, setTime] = useState('');
  const [linked, setLinked] = useState(null); // a client of the clinic found by the phone
  const [err, setErr] = useState('');
  const [now, setNow] = useState(false); // walk-in: start the visit right away
  const fixed = !!at?.client; // opened from the client's card: book this client only
  const ownerRef = useRef(), phoneRef = useRef(), petRef = useRef(), whenRef = useRef();
  useEffect(() => {
    if (!open) return;
    setV(EMPTY); setLinked(null); setErr(''); setNow(!!at.walkIn);
    setDate(at.iso || ymd(new Date())); setTime(at.min != null ? hm(at.min) : '');
    if (at.client) {
      setLinked(at.client);
      const p = at.pet || (at.client.pets.length === 1 ? at.client.pets[0] : null);
      setV({ ...EMPTY, owner: at.client.name, phone: at.client.phone || '', address: at.client.address || '', ...(p ? { pet: p.name, species: p.species || 'dog', breed: p.breed || '' } : {}) });
    }
  }, [open, at?.iso, at?.min]); // eslint-disable-line react-hooks/exhaustive-deps
  const clients = useMemo(() => (open ? clinicClients(vet, d.uid) : []), [open, vet, d.uid]);
  const hit = !linked && String(v.phone).replace(/\D/g, '').length >= 6 ? clients.find((o) => phoneHit(o.phone, v.phone) && String(o.phone).replace(/\D/g, '').slice(-8) === String(v.phone).replace(/\D/g, '').slice(-8)) : null;
  const set = (k) => (e) => { setV((x) => ({ ...x, [k]: k === 'phone' ? phoneInput(e.target.value) : e.target.value })); setErr(''); };
  const len = slotLen('vet');
  const start = time ? new Date(`${date}T${time}`) : null;
  function linkClient(o) { setLinked(o); setV((x) => ({ ...x, owner: o.name, phone: o.phone || x.phone, address: o.address || x.address })); }
  function pickPet(p) { setV((x) => ({ ...x, pet: p.name, species: p.species || 'dog', breed: p.breed || '' })); }
  function submit(e) {
    e.preventDefault();
    if (!v.owner.trim()) { flagError(ownerRef.current); setErr(t('val.ownerName')); return; }
    if (!isPhone(v.phone)) { flagError(phoneRef.current); setErr(t('val.phone')); return; }
    if (!v.pet.trim()) { flagError(petRef.current); setErr(t('val.petName')); return; }
    const known = linked?.pets.find((p) => p.name.toLowerCase() === v.pet.trim().toLowerCase());
    const pet = known ? { ...known } : { name: v.pet.trim(), species: v.species, breed: v.breed.trim() };
    if (now) {
      const c = bookManual({ clinicId: d.uid, ownerId: linked?.id || null, owner: v.owner, phone: v.phone, address: v.address, slot: new Date().toISOString(), text: v.text, pet });
      startVisit(c.id);
      d.toast(t('vet.mb.walkDone', { pet: c.pet.name }));
      onDone(c);
      return;
    }
    if (!start || Number.isNaN(start.getTime())) { flagError(whenRef.current); setErr(t('gr.appt.needTime')); return; }
    if (start <= new Date()) { flagError(whenRef.current); setErr(t('pro.slot.past')); return; }
    if (!slotFree(d.uid, 'vet', start, new Date(start.getTime() + len * 60e3))) { flagError(whenRef.current); setErr(t('vet.mb.taken')); return; }
    const c = bookManual({ clinicId: d.uid, ownerId: linked?.id || null, owner: v.owner, phone: v.phone, address: v.address, slot: start.toISOString(), text: v.text, pet });
    d.toast(t('vet.mb.done', { pet: c.pet.name, when: `${f.shortDate(date)}, ${time}` }));
    onDone(c);
  }
  return (
    <Modal open={open} onClose={() => onDone(null)} labelledBy="mbTitle" panelAs="form" panelProps={{ noValidate: true, onSubmit: submit }}>
      <div className="dash-modal__head">
        <h2 id="mbTitle">{t(at?.walkIn ? 'vet.mb.walkTitle' : fixed ? 'vet.mb.forClient' : 'vet.mb.title', { owner: at?.client?.name || '' })}</h2>
        <button type="button" className="icon-btn icon-btn--plain" data-close aria-label={t('dash.close')}><Icon name="x" /></button>
      </div>
      <div className="dash-modal__body">
        {at?.walkIn && (
          <div className="gr-seg" role="group" aria-label={t('vet.mb.walkWhen')}>
            <button type="button" aria-pressed={now} onClick={() => { setNow(true); setErr(''); }}><Icon name="stethoscope" size="xs" /> {t('vet.mb.walkNow')}</button>
            <button type="button" aria-pressed={!now} onClick={() => { setNow(false); setErr(''); }}><Icon name="calendar-days" size="xs" /> {t('vet.mb.walkLater')}</button>
          </div>
        )}
        {!fixed && <div className="dash-grid-2">
          <div className="field" ref={phoneRef}><Icon name="phone" /><div className="field__body"><label htmlFor="mbPhone">{t('gr.appt.phone')} *</label>
            <input id="mbPhone" type="tel" inputMode="tel" autoComplete="off" placeholder="+358 40 123 4567" value={v.phone} readOnly={!!linked} onChange={set('phone')} /></div></div>
          <div className="field" ref={ownerRef}><Icon name="user" /><div className="field__body"><label htmlFor="mbOwner">{t('gr.appt.owner')} *</label>
            <input id="mbOwner" autoComplete="off" value={v.owner} readOnly={!!linked} onChange={set('owner')} /></div></div>
        </div>}
        {!linked?.fromAccount && !fixed && (
          <div className="field"><Icon name="map-pin" /><div className="field__body"><label htmlFor="mbAddr">{t('vet.mb.address')}</label>
            <input id="mbAddr" autoComplete="off" placeholder={t('vet.mb.addressPh')} value={v.address} onChange={set('address')} /></div></div>
        )}
        {hit && (
          <div className="gr-owner-link">
            <img src={hit.img} alt="" />
            <span><b>{t('gr.appt.known', { owner: hit.name })}</b><small>{t('gr.appt.hasPets', { pets: hit.pets.map((p) => p.name).join(', ') })}</small></span>
            <button type="button" className="btn btn--soft btn--xs" onClick={() => linkClient(hit)}><Icon name="check" size="xs" /> {t('vet.mb.useClient')}</button>
          </div>
        )}
        {linked && (
          <div className="gr-owner-link is-on">
            <img src={linked.img} alt="" />
            <span><b>{t('vet.mb.forClient', { owner: linked.name })}</b><small>{linked.phone}</small></span>
            {!fixed && <button type="button" className="btn btn--ghost btn--xs" onClick={() => { setLinked(null); setV((x) => ({ ...x, owner: '', phone: '' })); }}>{t('gr.appt.otherOwner')}</button>}
          </div>
        )}
        {linked?.pets.length > 0 && (
          <div className="dash-chips">
            {linked.pets.map((p) => <button key={p.name} type="button" className="chip" aria-pressed={v.pet.toLowerCase() === p.name.toLowerCase()} onClick={() => pickPet(p)}>{p.img && <img src={p.img} alt="" />} {p.name}</button>)}
          </div>
        )}
        <div className="dash-grid-2">
          <div className="field" ref={petRef}><Icon name="paw-print" /><div className="field__body"><label htmlFor="mbPet">{t('gr.appt.pet')} *</label>
            <input id="mbPet" autoComplete="off" value={v.pet} onChange={set('pet')} /></div></div>
          <div className="field"><Icon name="dna" /><div className="field__body"><label htmlFor="mbBreed">{t('gr.appt.breed')}</label>
            <input id="mbBreed" autoComplete="off" value={v.breed} onChange={set('breed')} /></div></div>
        </div>
        <div className="dash-chips">
          {['dog', 'cat', 'other'].map((s) => <button key={s} type="button" className="chip" aria-pressed={v.species === s} onClick={() => setV((x) => ({ ...x, species: s }))}>{t('pet.' + s)}</button>)}
        </div>
        <div className="field field--top"><Icon name="stethoscope" /><div className="field__body"><label htmlFor="mbText">{t('vet.mb.reason')}</label>
          <textarea id="mbText" rows="2" value={v.text} onChange={set('text')} /></div></div>
        {!now && <div className="dash-grid-2" ref={whenRef} style={{ gridTemplateColumns: 'minmax(0, 1fr) minmax(0, 1fr)' }}>
          <div className="field"><Icon name="calendar-days" /><div className="field__body"><label htmlFor="mbDate">{t('gr.appt.date')}</label>
            <input id="mbDate" type="date" min={ymd(new Date())} value={date} onChange={(e) => { setDate(e.target.value); setErr(''); }} /></div></div>
          <div className="field"><Icon name="clock" /><div className="field__body"><label htmlFor="mbTime">{t('gr.appt.time')} · {t('gr.min', { n: len })}</label>
            <input id="mbTime" type="time" step="1800" value={time} onChange={(e) => { setTime(e.target.value); setErr(''); }} /></div></div>
        </div>}
        <p className="muted" style={{ fontSize: '.78rem', margin: 0 }}><Icon name="info" size="xs" /> {t(now ? 'vet.mb.walkNote' : 'vet.mb.note')}</p>
        {err && <div className="dash-policy dash-policy--warn"><Icon name="alert-triangle" size="sm" /><span>{err}</span></div>}
      </div>
      <div className="dash-modal__foot">
        <button type="button" className="btn btn--line btn--sm" data-close>{t('dash.cancel')}</button>
        <button type="submit" className="btn btn--primary btn--sm"><Icon name={now ? 'stethoscope' : 'calendar-check'} size="sm" /> {t(now ? 'vet.mb.walkSave' : 'vet.mb.save')}</button>
      </div>
    </Modal>
  );
}
