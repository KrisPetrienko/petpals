/* Direct job offer: the owner offers a job to one chosen provider (favourite / known sitter) with pet, dates,
   time and place. The price is not typed: it is calculated from the provider's own rates (to the minute for hourly
   rates, from the salon's price list for grooming); the provider may give a discount when they accept. The provider has the market's inviteHours to accept; the money is held only when they accept.
   target: { slug, convId? } (see lib/pros.js, lib/invites.js) */
import { useEffect, useRef, useState } from 'react';
import Icon from '../../../components/Icon.jsx';
import Modal from '../../../components/Modal.jsx';
import AddressPicker, { placeFromProfile, requestPlace } from '../../../components/AddressPicker.jsx';
import { flagError, inDays, notPast, notPastPair } from '../../../lib/utils.js';
import { proBySlug } from '../../../lib/pros.js';
import { sizeOfPet } from '../../../lib/sitterProfile.js';
import { FIXED_WHERE, SERVICES, SPECIES } from '../data.js';
import { useDash, useFmt } from '../shared.jsx';
import ChecklistEditor, { CHECKLIST_SVCS, cleanChecklist, starterChecklist, stayDays } from '../ChecklistEditor.jsx';

const GROOM_SVCS = ['fullGroom', 'bath', 'haircut', 'deshed', 'nails', 'ears', 'teeth', 'spa'];
const SIZES = ['S', 'M', 'L', 'XL'];
const RANGE = ['sitting', 'boarding'];            // several days: from – to
/* Walks and home visits with a sitter's 30 / 60 min prices: booked like in the owner's request form — one day (or until
   a last day), several walks / visits a day, each with its start (the end follows from the length) */
const SLOTTED = ['walking', 'sitting'];
const SLOT0 = { walking: '17:00', sitting: '09:00' };
const ONE_TIME = ['grooming', 'vetVisit', 'taxi']; // a visit / a ride: date + one time
/* a size the salon takes: the pet's own, else the nearest one it does */
const fitSize = (pro, z) => { const ok = pro?.listing?.sizes; if (!ok?.length || ok.includes(z)) return z; const i = SIZES.indexOf(z); return [...ok].sort((a, b) => Math.abs(SIZES.indexOf(a) - i) - Math.abs(SIZES.indexOf(b) - i))[0]; };
const sizeOf = (p) => { const w = Number(p?.weight); if (!w) return p?.species === 'cat' ? 'S' : 'M'; return w < 10 ? 'S' : w < 25 ? 'M' : w < 40 ? 'L' : 'XL'; };
/** Does this provider take this pet (their profile: accepted species and, for dogs, sizes)? */
const sizeOk = (p, pet) => pet.species !== 'dog' || !p?.listing?.sizes?.length || p.listing.sizes.includes(sizeOfPet(pet));
const takes = (p, pet, svc) => !pet || ((!p?.pets || p.pets.includes(pet.species)) && sizeOk(p, pet) && (svc !== 'walking' || pet.species === 'dog'));
const mins = (hm) => { const [h, m] = String(hm).split(':').map(Number); return h * 60 + (m || 0); };

/** Total from the provider's own rate for this service (their profile), to the minute:
    hourly → minutes / 60 × days · per walk / visit / session of N min → minutes / N × days ·
    per night / day → nights (the hours are check-in / out) · a fixed visit (vet) → one.
    Returns { total (EUR), kind, minutes, days, nights } — the parts are shown to the owner as the calculation. */
function calcPrice(rate, svc, from, to, t1, t2, len, perDay = 1) {
  if (!rate) return null;
  const range = RANGE.includes(svc);
  const nights = range ? Math.max(1, Math.round((new Date(to) - new Date(from)) / 864e5)) : 0;
  const days = range ? nights + 1 : 1;
  // a sitter's walk / home visit: the chosen length (30 / 60 min) at its own price × walks / visits a day × days
  // (from – to inclusive; one day when to = from)
  if (rate.durs) {
    const [min, amount] = rate.durs.find((x) => x[0] === len) || rate.durs[0];
    const ds = Math.max(1, Math.round((new Date(to) - new Date(from)) / 864e5) + 1);
    return { total: Math.round(amount * perDay * ds * 100) / 100, kind: rate.kind, minutes: min, amount, perDay, days: ds, nights: Math.max(1, nights) };
  }
  const minutes = Math.max(0, mins(t2) - mins(t1));
  const k = rate.kind;
  const units = k === 'night' || k === 'day' ? Math.max(1, nights)
    : k === 'hr' ? (minutes / 60) * days
    : rate.min ? (minutes / rate.min) * days
    : k === 'walk' || k === 'sitVisit' ? days : 1;
  return { total: Math.round(rate.amount * units * 100) / 100, kind: k, minutes, days, nights: Math.max(1, nights) };
}

export default function InviteModal({ target }) {
  const f = useFmt();
  const d = useDash();
  const { t } = f;
  const open = !!target;
  // Keep the last provider visible while the dialog animates closed
  const last = useRef(null);
  const live = target ? proBySlug(target.slug) : null;
  if (live) last.current = live;
  const p = last.current;

  const [svc, setSvc] = useState('sitting');
  const [pet, setPet] = useState('');
  const [from, setFrom] = useState(inDays(3));
  const [to, setTo] = useState(inDays(5));
  const [t1, setT1] = useState('09:00');
  const [t2, setT2] = useState('18:00');
  const [wherePick, setWhere] = useState('home');
  const where = FIXED_WHERE[svc] || wherePick; // sitting / boarding: the place is part of the service
  const [addr, setAddr] = useState(() => placeFromProfile(d.profile)); // components/AddressPicker.jsx
  const [notes, setNotes] = useState('');
  const [groomSvcs, setGroomSvcs] = useState(['bath', 'nails']);
  const [size, setSize] = useState('M');
  const [checklist, setChecklist] = useState([]);
  const [len, setLen] = useState(30);       // sitters' walks / visits: 30 or 60 min (what they offer)
  const [slots, setSlots] = useState(['09:00']); // walks / visits of a day: their start times
  const [multiDay, setMultiDay] = useState(false); // walks / visits: false = one day, true = until a last day
  const [slotErr, setSlotErr] = useState('');
  // Today picked: no default time in the past (moved up to the next half hour)
  useEffect(() => {
    if (from === to) { const [a, b] = notPastPair(from, t1, t2); if (a !== t1) { setT1(a); setT2(b); } }
    else { const a = notPast(from, t1); if (a !== t1) setT1(a); }
    const ss = slots.map((x) => notPast(from, x)); if (ss.some((x, i) => x !== slots[i])) setSlots(ss);
  }, [from, to, svc, open]); // eslint-disable-line react-hooks/exhaustive-deps
  const refs = { from: useRef(null), time: useRef(null), addr: useRef(null), amount: useRef(null), groom: useRef(null) };

  const petObj = d.pets.find((x) => x.name === pet);

  // Fresh form every time the dialog opens for a provider
  useEffect(() => {
    if (!open || !live) return;
    const s = live.svcs[0] || 'sitting';
    const firstPet = d.pets.find((x) => takes(live, x, s)) || d.pets[0];
    setSvc(s);
    setPet(firstPet?.name || '');
    setFrom(inDays(3)); setTo(inDays(RANGE.includes(s) ? 5 : 3));
    setT1(s === 'walking' ? '17:00' : s === 'grooming' ? '10:00' : '09:00');
    setT2(s === 'walking' ? '18:00' : s === 'training' ? '10:00' : '18:00');
    setWhere(s === 'grooming' || s === 'vetVisit' ? 'sitter' : 'home');
    setAddr(placeFromProfile(d.profile));
    setNotes('');
    // a salon: its own price list (its services, its names, its prices) — start with a bath + nails if it has them, else its first service
    const menu0 = live.listing?.menu || [];
    const pre = ['bath', 'nails'].filter((k) => menu0.some((m) => m.k === k));
    setGroomSvcs(menu0.length ? (pre.length ? pre : [menu0[0].k]) : ['bath', 'nails']);
    setSize(fitSize(live, sizeOf(firstPet)));
    setChecklist(starterChecklist(firstPet?.species, t));
    setLen(live.offers[s]?.durs?.[0]?.[0] || 30);
    setSlots([SLOT0[s] || '09:00']);
    setMultiDay(false);
    setSlotErr('');
    Object.values(refs).forEach((r) => r.current?.classList.remove('is-error'));
  }, [open, target?.slug]); // eslint-disable-line react-hooks/exhaustive-deps

  const oneTime = ONE_TIME.includes(svc);
  const rate = p?.offers[svc];
  const slotted = SLOTTED.includes(svc) && !!rate?.durs;
  const range = slotted ? multiDay : RANGE.includes(svc);
  const end = range ? to : from; // the last day
  const W = (k, v) => t((svc === 'walking' ? 'dash.req.walk.' : 'dash.req.visit.') + k, v); // texts of walks / visits
  // the salon's price list as it is now (Prices in the groomer cabinet): services that are on, EUR per size it takes
  const groomMenu = svc === 'grooming' && p?.listing?.menu?.length ? p.listing.menu : null;
  const groomList = groomMenu ? Object.fromEntries(groomMenu.map((m) => [m.k, m])) : null;
  const groomSizes = groomMenu && p.listing.sizes?.length ? SIZES.filter((z) => p.listing.sizes.includes(z)) : SIZES;
  const groomName = (k) => groomList?.[k]?.name || t('gr.svc.' + k);
  const groomTotal = groomList ? groomSvcs.filter((k) => groomList[k]).reduce((sum, k) => sum + (groomList[k].price[size] || 0), 0) : 0;
  const est = !p ? null : groomList ? { total: groomTotal, kind: 'groom' } : calcPrice(rate, svc, from, end, t1, t2, len, slotted ? slots.length : 1);
  // How the total was calculated: "15 €/hr × 2 h 30 min × 3 days"
  const dur = (m) => [Math.floor(m / 60) && t('dash.inv.hN', { n: Math.floor(m / 60) }), m % 60 && t('dash.inv.minN', { n: m % 60 })].filter(Boolean).join(' ') || t('dash.inv.minN', { n: 0 });
  const calcLine = !est ? '' : est.kind === 'groom' ? t('dash.inv.groomRate', { size })
    : rate.durs ? [t('dash.inv.perDur', { p: f.money(est.amount), dur: dur(est.minutes) }),
      est.perDay > 1 ? t('dash.inv.perDayN', { n: est.perDay }) : null,
      est.days > 1 ? t('dash.inv.daysN', { n: est.days }) : null,
    ].filter(Boolean).join(' × ')
    : [rate.min && est.kind !== 'hr' ? t('dash.inv.perDur', { p: f.money(rate.amount), dur: dur(rate.min) }) : f.priceLabel(rate),
      est.kind === 'hr' || rate.min ? dur(est.minutes) : null,
      est.kind === 'night' || est.kind === 'day' ? t('dash.inv.nightsN', { n: est.nights }) : null,
      (est.kind === 'hr' || rate.min || est.kind === 'walk' || est.kind === 'sitVisit') && est.days > 1 ? t('dash.inv.daysN', { n: est.days }) : null,
    ].filter(Boolean).join(' × ');

  /* "17:00" + 30 → "17:30" (a walk ends when its length is over) */
  const plusMin = (hm, m) => { const x = (mins(hm) + m) % 1440; return `${String(Math.floor(x / 60)).padStart(2, '0')}:${String(x % 60).padStart(2, '0')}`; };
  const pickLen = (m) => { setLen(m); setSlotErr(''); };
  /* walks / visits of a day: the next one starts 4 h after the last (by the evening at the latest) */
  const addSlot = () => setSlots((ss) => { const h = Math.min(21, Math.floor(mins(ss[ss.length - 1]) / 60) + 4); return [...ss, `${String(h).padStart(2, '0')}:00`]; });
  const setSlot = (i, v) => { setSlots((ss) => ss.map((x, j) => (j === i ? v : x))); setSlotErr(''); };
  const removeSlot = (i) => { setSlots((ss) => ss.filter((_, j) => j !== i)); setSlotErr(''); };
  function pickSvc(s) {
    if (s !== svc && SLOTTED.includes(s)) { setSlots([SLOT0[s]]); setMultiDay(false); setSlotErr(''); } // walks ↔ visits start over
    setSvc(s);
    const ds = p?.offers[s]?.durs;
    if (ds) pickLen(ds.some((x) => x[0] === len) ? len : ds[0][0]);
    if (!takes(p, petObj, s)) { const ok = d.pets.find((x) => takes(p, x, s)); if (ok) pickPet(ok.name); }
    if (RANGE.includes(s) && !SLOTTED.includes(s) && to <= from) setTo(inDays(Math.round((new Date(from) - new Date(inDays(0))) / 864e5) + 2));
    if (s === 'grooming' || s === 'vetVisit') setWhere('sitter');
  }
  function pickPet(name) {
    const np = d.pets.find((x) => x.name === name);
    setPet(name);
    setSize(fitSize(p, sizeOf(np)));
    setChecklist(starterChecklist(np?.species, t));
  }

  function onSubmit(e) {
    e.preventDefault();
    if (!live) return;
    // walks / visits: in time order, none overlapping (each lasts the chosen length)
    const sorted = slotted ? [...slots].sort((a, b) => mins(a) - mins(b)) : null;
    if (slotted && (sorted.some((s) => !s) || sorted.some((s, i) => i > 0 && mins(s) < mins(sorted[i - 1]) + len))) {
      setSlotErr(W('errOverlap')); flagError(refs.time.current); return;
    }
    const start = new Date(`${from}T${slotted ? sorted[0] : t1}`);
    if (!from || !(start > new Date())) { flagError(refs.from.current); return; }
    if (!slotted && !oneTime && mins(t2) <= mins(t1)) { flagError(refs.time.current); return; }
    if (!takes(live, petObj, svc)) return;
    if (svc === 'grooming' && !groomSvcs.length) { flagError(refs.groom.current); return; }
    if (!String(addr.addr || '').trim()) { flagError(refs.addr.current); refs.addr.current.querySelector('input').focus(); return; }
    if (!(est?.total > 0)) { flagError(refs.amount.current); return; }
    const price = est.total; // EUR, by the provider's rates
    const ok = d.sendInvite(live, {
      // walks / visits: every one of the day ("08:00–08:30, 18:00–18:30"), the first one is the start
      svc, pet: pet || '—', from, to: end, where, ...requestPlace(addr), notes: notes.trim(),
      time: slotted ? sorted.map((s) => `${s}–${plusMin(s, len)}`).join(', ') : oneTime ? t1 : `${t1}–${t2}`,
      ...(slotted ? { [svc === 'walking' ? 'walks' : 'visits']: sorted.map((s) => ({ t1: s, t2: plusMin(s, len) })) } : {}),
      budget: price, budgetKind: 'total',
      ...(svc === 'grooming' ? (() => {
        const keys = groomMenu ? groomMenu.map((m) => m.k).filter((k) => groomSvcs.includes(k)) : GROOM_SVCS.filter((k) => groomSvcs.includes(k));
        // the salon's own names (its new services, renamed ones) travel with the request: the owner, chats and cards show them
        const names = Object.fromEntries(keys.filter((k) => groomList?.[k]?.name).map((k) => [k, groomList[k].name]));
        return { services: keys, size, flags: [], ...(Object.keys(names).length ? { svcNames: names } : {}) };
      })() : {}),
    }, CHECKLIST_SVCS.includes(svc) ? cleanChecklist(checklist) : []);
    if (ok) d.closeModal();
  }

  const L = (key) => (svc === 'grooming' ? t('dash.req.groom.' + key) : t('dash.req.' + key));
  /* why this provider can't take this pet for this service ('' = they can): walks are for dogs only, the species
     they don't take, the dog size they don't take */
  const whyNot = (x) => {
    if (!p || takes(p, x, svc)) return '';
    if (p.pets && !p.pets.includes(x.species)) return t('dash.inv.noSpeciesOf', { name: p.name, kind: t('anq.pets.' + (x.species === 'rabbit' ? 'other' : x.species)).toLowerCase() });
    if (!sizeOk(p, x)) return t('dash.inv.noSize');
    return t('dash.inv.dogsOnly');
  };
  const card = d.payMethods.find((m) => m.def) || d.payMethods[0];
  const cardLabel = card ? (card.wallet ? card.type : `${card.type} •• ${card.last4}`) : '';
  const toggle = (list, v) => (list.includes(v) ? list.filter((x) => x !== v) : [...list, v]);

  return (
    <Modal open={open && !!p} onClose={d.closeModal} labelledBy="invTitle" panelAs="form" panelClass="dash-modal__panel--inv" panelProps={{ noValidate: true, onSubmit }}>
      <div className="dash-modal__head">
        <h2 id="invTitle">{t('dash.inv.title')}</h2>
        <button type="button" className="icon-btn icon-btn--plain" data-close aria-label={t('dash.close')}><Icon name="x" /></button>
      </div>
      {p && (
        <div className="dash-modal__body dash-inv">
          <div className="dash-summary">
            <img src={p.img} alt="" style={{ borderRadius: '50%' }} />
            <div><b>{p.name}</b><small>{t('prole.' + p.roleKey)} · ★ {f.rating(p.rating)}{p.pets ? ' · ' + p.pets.map((k) => t('pet.' + k)).join(', ') : ''}</small></div>
          </div>

          <div className="dash-inv__grid">
            <div>
              <p className="dash-label">{t('dash.req.what')}</p>
              <div className="dash-chips">
                {p.svcs.map((v) => (
                  <button key={v} type="button" className="chip chip--sm" aria-pressed={svc === v} onClick={() => pickSvc(v)}>
                    <Icon name={SERVICES[v].icon} size="xs" /> <span>{f.svcName(v)} · {f.priceLabel(p.offers[v])}{p.offers[v].min ? ` (${dur(p.offers[v].min)})` : ''}</span>
                  </button>
                ))}
              </div>
            </div>
            <div>
              <p className="dash-label">{t('dash.req.which')}</p>
              <div className="dash-chips">
                {d.pets.map((x) => (
                  <button key={x.name} type="button" className="chip chip--sm" aria-pressed={x.name === pet} onClick={() => pickPet(x.name)}
                    disabled={!takes(p, x, svc)} title={whyNot(x) || undefined}>
                    <img src={x.photos[0]} alt="" /> {x.name} {SPECIES[x.species]}
                  </button>
                ))}
              </div>
              {/* why a pet can't be picked — said on the screen, not only in a tooltip */}
              {d.pets.some((x) => whyNot(x)) && (
                <ul className="dash-inv__why">
                  {d.pets.filter((x) => whyNot(x)).map((x) => <li key={x.name}><Icon name="alert-circle" size="xs" /> <span><b>{x.name}</b> — {whyNot(x)}</span></li>)}
                </ul>
              )}
            </div>
          </div>

          {svc === 'grooming' && (
            <div className="dash-inv__grid">
              <div ref={refs.groom}>
                <p className="dash-label">{t('dash.req.groom.svcs')}</p>
                <div className="dash-chips">
                  {(groomMenu ? groomMenu.map((m) => m.k) : GROOM_SVCS).map((k) => (
                    <button key={k} type="button" className="chip chip--sm" aria-pressed={groomSvcs.includes(k)}
                      onClick={() => { setGroomSvcs((s) => toggle(s, k)); refs.groom.current.classList.remove('is-error'); }}>{groomName(k)}{groomList ? ' · ' + (groomList[k].price[size] ? f.money(groomList[k].price[size]) : '—') : ''}{groomList?.[k]?.min ? <small className="muted"> · {t('gr.min', { n: groomList[k].min })}</small> : null}</button>
                  ))}
                </div>
              </div>
              <div>
                <p className="dash-label">{t('dash.req.groom.size')}</p>
                <div className="dash-chips">
                  {groomSizes.map((s) => <button key={s} type="button" className="chip chip--sm" aria-pressed={size === s} onClick={() => setSize(s)}>{t('gr.size.' + s)}</button>)}
                </div>
              </div>
            </div>
          )}

          {slotted ? (
            /* walks / home visits — like the owner's request form: a day (or until a last day), the length, then every
               walk / visit of the day with its start; the end follows from the length */
            <div className="inv-when">
              <p className="dash-label">{t('dash.req.when')}</p>
              <div className="dash-inv__when dash-inv__when--2">
                <div className="field" ref={refs.from}><Icon name="calendar-days" /><div className="field__body">
                  <label htmlFor="invFrom">{multiDay ? t('search.from') : t('dash.req.groom.date')}</label>
                  <input id="invFrom" type="date" min={f.TODAY} value={from} onChange={(e) => { const v = e.target.value; setFrom(v); if (to < v) setTo(v); refs.from.current.classList.remove('is-error'); }} />
                </div></div>
                {multiDay ? (
                  <div className="field inv-lastday"><Icon name="calendar-check" /><div className="field__body">
                    <label htmlFor="invTo">{t('dash.req.walk.lastDay')}</label>
                    <input id="invTo" type="date" min={from || f.TODAY} value={to} onChange={(e) => setTo(e.target.value)} />
                  </div>
                    <button type="button" className="icon-btn icon-btn--plain" aria-label={t('dash.req.walk.oneDay')} title={t('dash.req.walk.oneDay')} onClick={() => { setMultiDay(false); setTo(from); }}><Icon name="x" size="sm" /></button>
                  </div>
                ) : (
                  <button type="button" className="inv-addday" onClick={() => { setMultiDay(true); if (to <= from) { const n = new Date(from + 'T00:00'); n.setDate(n.getDate() + 2); setTo(`${n.getFullYear()}-${String(n.getMonth() + 1).padStart(2, '0')}-${String(n.getDate()).padStart(2, '0')}`); } }}>
                    <Icon name="calendar-plus" size="sm" /> <span>{t('dash.req.walk.addDay')}</span>
                  </button>
                )}
              </div>
              <p className="field-err dash-inv__err">{t('dash.inv.pastErr')}</p>

              {rate.durs.length > 1 && (
                <div className="inv-len">
                  <span className="dash-label">{t('dash.inv.len')}</span>
                  <div className="dash-chips">
                    {rate.durs.map(([m, a]) => (
                      <button key={m} type="button" className="chip chip--sm" aria-pressed={len === m} onClick={() => pickLen(m)}>{t('anq.minN', { n: m })} · {f.money(a)}</button>
                    ))}
                  </div>
                </div>
              )}

              <div className="inv-slots" ref={refs.time}>
                <p className="dash-label">{W('title')}</p>
                {slots.map((s, i) => (
                  <div key={i} className="inv-slot">
                    <span className="inv-slot__n">{W('n', { n: i + 1 })}</span>
                    <div className="field"><Icon name="clock" /><div className="field__body">
                      <label htmlFor={'invSlot' + i}>{t('dash.req.start')}</label>
                      <input id={'invSlot' + i} type="time" step="900" value={s} onChange={(e) => { setSlot(i, e.target.value); refs.time.current.classList.remove('is-error'); }} />
                    </div></div>
                    <span className="inv-slot__end"><Icon name="arrow-right" size="xs" /> {s ? plusMin(s, len) : '—'}<small>{t('anq.minN', { n: len })}</small></span>
                    <button type="button" className="icon-btn icon-btn--plain" aria-label={W('remove')} title={W('remove')} disabled={slots.length === 1} onClick={() => removeSlot(i)}><Icon name="x" size="sm" /></button>
                  </div>
                ))}
                {slotErr && <p className="field-err" style={{ display: 'block' }}>{slotErr}</p>}
                <div className="inv-slots__foot">
                  {slots.length < 6 && <button type="button" className="btn btn--soft btn--xs" onClick={addSlot}><Icon name="plus" size="xs" /> {W('add')}</button>}
                  <small className="muted">{W('hint', { n: slots.length })}</small>
                </div>
              </div>
            </div>
          ) : (
          <div>
            <p className="dash-label">{t('dash.req.when')}</p>
            {/* dates on one line, times under them (4 fields: from – to, start – end); 2–3 fields: one line */}
            <div className={`dash-inv__when dash-inv__when--${(range ? 2 : 1) + (oneTime ? 1 : 2)}`}>
              <div className="field" ref={refs.from}><Icon name="calendar-days" /><div className="field__body">
                <label htmlFor="invFrom">{range ? t('search.from') : t('dash.req.groom.date')}</label>
                <input id="invFrom" type="date" min={f.TODAY} value={from} onChange={(e) => { const v = e.target.value; setFrom(v); if (to < v) setTo(v); refs.from.current.classList.remove('is-error'); }} />
              </div></div>
              {range && (
                <div className="field"><Icon name="calendar-check" /><div className="field__body">
                  <label htmlFor="invTo">{t('search.to')}</label>
                  <input id="invTo" type="date" min={from || f.TODAY} value={to} onChange={(e) => setTo(e.target.value)} />
                </div></div>
              )}
              <div className="field" ref={refs.time}><Icon name="clock" /><div className="field__body">
                <label htmlFor="invT1">{oneTime ? t('dash.req.groom.time') : t('dash.req.start')}</label>
                <input id="invT1" type="time" step="900" value={t1} onChange={(e) => { setT1(e.target.value); refs.time.current.classList.remove('is-error'); }} />
              </div></div>
              {!oneTime && (
                <div className="field"><Icon name="clock-4" /><div className="field__body">
                  <label htmlFor="invT2">{t('dash.req.end')}</label>
                  <input id="invT2" type="time" step="900" value={t2} onChange={(e) => { setT2(e.target.value); refs.time.current.classList.remove('is-error'); }} />
                </div></div>
              )}
            </div>
            <p className="field-err dash-inv__err">{t('dash.inv.pastErr')}</p>
          </div>
          )}

          <div className="dash-inv__grid">
            <div>
              <p className="dash-label">{t('dash.req.where')}</p>
              {FIXED_WHERE[svc] ? <p className="dash-where-fixed"><Icon name={SERVICES[svc].icon} size="xs" /> <span>{t('svc.' + svc + '.desc')}</span></p> : (
                <div className="dash-chips">
                  {['home', 'sitter'].map((v) => (
                    <button key={v} type="button" className="chip chip--sm" aria-pressed={where === v} onClick={() => setWhere(v)} title={L(v + 'D')}>{L(v)}</button>
                  ))}
                </div>
              )}
              <div style={{ marginTop: '.6rem' }}>
                <AddressPicker id="inv" value={addr} near={d.profile.geo} streetLabel="dash.req.address" showZip={false}
                  fieldRef={(k, el) => { if (k === 'addr') refs.addr.current = el; }}
                  onChange={(patch) => { setAddr((x) => ({ ...x, ...patch })); refs.addr.current?.classList.remove('is-error'); }} />
              </div>
            </div>
            <div>
              <p className="dash-label">{t('dash.inv.price')}</p>
              {/* calculated from the provider's rates — not editable; they may give a discount when accepting */}
              <div className="dash-inv__total" ref={refs.amount} aria-live="polite">
                <small>{t('dash.inv.total')}</small>
                <b id="invAmount">{est && est.total > 0 ? f.money2(est.total) : '—'}</b>
                <span>{calcLine}</span>
              </div>
              <p className="muted dash-inv__hint">{t(est?.kind === 'night' || est?.kind === 'day' ? 'dash.inv.byNights' : rate?.durs ? 'dash.inv.byRates' : est?.kind === 'hr' || rate?.min ? 'dash.inv.byTime' : 'dash.inv.byRates')}</p>
            </div>
          </div>

          <div className="field field--top"><Icon name="notebook-pen" /><div className="field__body">
            <label htmlFor="invNotes">{t('dash.inv.notes')}</label>
            <textarea id="invNotes" rows="2" placeholder={t('dash.inv.notesPh', { pet: pet || '' })} value={notes} onChange={(e) => setNotes(e.target.value)} />
          </div></div>

          {CHECKLIST_SVCS.includes(svc) && (
            <details className="dash-inv__cl">
              <summary><Icon name="clipboard-check" size="xs" /> {t('dash.cl.title')} · {t('dash.cl.count', { n: cleanChecklist(checklist).length })}</summary>
              <ChecklistEditor items={checklist} species={petObj?.species} days={stayDays(from, to)} idPrefix="invCl" onChange={setChecklist} />
            </details>
          )}

          <div className="dash-policy dash-policy--ok">
            <Icon name="shield-check" size="sm" />
            <span><b>{t('dash.inv.howTitle', { h: d.rules.inviteHours })}</b>{cardLabel ? t('dash.inv.how', { card: cardLabel }) : t('dash.inv.howNoCard')}</span>
          </div>
        </div>
      )}
      <div className="dash-modal__foot">
        <button type="button" className="btn btn--line btn--sm" data-close>{t('dash.cancel')}</button>
        <button type="submit" className="btn btn--primary btn--sm"><Icon name="send" size="sm" /> <span>{t('dash.inv.send')}</span></button>
      </div>
    </Modal>
  );
}
