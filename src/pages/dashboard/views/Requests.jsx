import { useEffect, useRef, useState } from 'react';
import { requireReady } from '../../../components/ReadyGate.jsx';
import { createPortal } from 'react-dom';
import { useSearchParams } from 'react-router-dom';
import Icon from '../../../components/Icon.jsx';
import Modal from '../../../components/Modal.jsx';
import AddressPicker, { placeFromProfile, requestPlace } from '../../../components/AddressPicker.jsx';
import { curSymbol, eurTo, flagError, inDays, ls, notPast, notPastPair, okPrice, priceIn, toEur, ymd } from '../../../lib/utils.js';
import { FIXED_WHERE, PRICE_LIST_SVCS, SERVICES, SPECIES, groupOf, reqStart, tabOf } from '../data.js';
import { ReqCard, StatusPill, reqT, sitterOf, useDash, useFmt } from '../shared.jsx';
import AskFields from './AskFields.jsx';
import ShowMore, { useShowMore } from '../../../components/ShowMore.jsx';
import { VetReqCard, useCaseTitle, useVetRequests, vetTabOf } from '../vet/VetCases.jsx';
import ChecklistEditor, { CHECKLIST_SVCS, cleanChecklist, starterChecklist, stayDays } from '../ChecklistEditor.jsx';

const FORM_SERVICES = ['walking', 'sitting', 'boarding', 'grooming', 'training', 'vetVisit']; // pet taxi: off for now
const TABS = ['active', 'past', 'cancelled'];
/* The owner's budget is for the whole request (all days, walks and visits together): providers see "up to €X in total" */
/* Grooming: the groomers' standard services (same keys as their price list), sizes and things the groomer should know */
const GROOM_SVCS = ['fullGroom', 'bath', 'haircut', 'deshed', 'nails', 'ears', 'teeth', 'spa'];
const SIZES = ['S', 'M', 'L', 'XL'];
const GROOM_FLAGS = ['mats', 'anxious', 'sensitive', 'firstTime'];
/** Size class from the pet's weight (groomers' S < 10 kg, M 10–25, L 25–40, XL 40+); cats default to S */
const sizeOf = (p) => {
  const w = Number(p?.weight);
  if (!w) return p?.species === 'cat' ? 'S' : 'M';
  return w < 10 ? 'S' : w < 25 ? 'M' : w < 40 ? 'L' : 'XL';
};
/* Dog walking and in-home sitting are booked as time slots (walks / visits): one day or until a last day,
   several slots a day, the same every day. Default first slot per service: */
const SLOT0 = { walking: { t1: '08:00', t2: '09:00' }, sitting: { t1: '09:00', t2: '10:00' } };

export default function Requests() {
  const f = useFmt();
  const d = useDash();
  const { t } = f;
  const today = ymd(new Date());

  const [svc, setSvc] = useState('sitting');
  // the dates start from today (the start time is checked on publish: it must not have passed yet)
  const [from, setFrom] = useState(inDays(0));
  const [to, setTo] = useState(inDays(3));
  const [walkDays, setWalkDays] = useState(false); // walking / sitting: false = one day (to = from), true = until a last day
  const [t1, setT1] = useState('09:00');
  const [groomTime, setGroomTime] = useState(''); // grooming: preferred time, optional ('' = any time that day)
  const [t2, setT2] = useState('18:00');
  // Dog walking / in-home sitting: several walks / visits a day (each with its own start / end), the same every day
  const [walks, setWalks] = useState([SLOT0.sitting]);
  const [resetN, setResetN] = useState(0); // bumped when the form starts over: default times are checked again
  // On today's date no default time lies in the past: start times move up to the next half hour (ends keep their length)
  useEffect(() => {
    const one = from === to;
    if (one) { const [a, b] = notPastPair(from, t1, t2); if (a !== t1) { setT1(a); setT2(b); } }
    else { const a = notPast(from, t1); if (a !== t1) setT1(a); }
    if (groomTime) { const g = notPast(from, groomTime); if (g !== groomTime) setGroomTime(g); }
    const ws = walks.map((w) => { const [a, b] = notPastPair(from, w.t1, w.t2); return a === w.t1 ? w : { ...w, t1: a, t2: b }; });
    if (ws.some((w, i) => w !== walks[i])) setWalks(ws);
  }, [from, to, svc, resetN]); // eslint-disable-line react-hooks/exhaustive-deps
  const walksRef = useRef(null);
  const [walkErr, setWalkErr] = useState('');
  const clearWalkErr = () => { setWalkErr(''); walksRef.current?.classList.remove('is-error'); };
  const setWalk = (i, k, v) => { setWalks((ws) => ws.map((w, j) => (j === i ? { ...w, [k]: v } : w))); clearWalkErr(); };
  const addWalk = () => setWalks((ws) => {
    // the next walk starts 4 hours after the last one (capped at the evening)
    const last = ws[ws.length - 1];
    const h = Math.min(21, Number(last.t2.slice(0, 2)) + 4);
    const pad = (n) => String(n).padStart(2, '0');
    return [...ws, { t1: `${pad(h)}:00`, t2: `${pad(h + 1)}:00` }];
  });
  const removeWalk = (i) => { setWalks((ws) => ws.filter((_, j) => j !== i)); clearWalkErr(); };
  const [wherePick, setWhere] = useState('home');
  const where = FIXED_WHERE[svc] || wherePick; // sitting / boarding: the place is part of the service
  // Address starts from the owner's profile and follows it until the owner types another one here
  // (street, flat, postcode, town and the point on the map: components/AddressPicker.jsx)
  const profilePlace = placeFromProfile(d.profile);
  const profileKey = JSON.stringify(profilePlace);
  const [addr, setAddr] = useState(profilePlace);
  const [addrTouched, setAddrTouched] = useState(false);
  useEffect(() => { if (!addrTouched) setAddr(profilePlace); }, [profileKey]); // eslint-disable-line react-hooks/exhaustive-deps
  // Budget: amount as typed + the currency it was typed in (like provider offers), unit, or negotiable
  const [budget, setBudget] = useState({ v: String(eurTo(40, f.currency)), c: f.currency });
  const [negotiable, setNegotiable] = useState(false);
  const budgetShown = budget.v === '' ? '' : String(priceIn(budget.v, budget.c, f.currency));
  const budgetField = useRef(null);
  const [notes, setNotes] = useState('');
  const [notesTouched, setNotesTouched] = useState(false);
  const [flashId, setFlashId] = useState(null);
  const [sent, setSent] = useState(null); // the request just sent → "Request sent" dialog

  const formRef = useRef(null);
  // variant A: the form stays folded until a service tile (or a "New request" link) opens it
  const [formOpen, setFormOpen] = useState(false);
  const [petF, setPetF] = useState('all');
  const [allPros, setAllPros] = useState(false);
  const openForm = (v) => { if (!requireReady()) return; if (v) pickSvc(v); setFormOpen(true); };
  // the form lives in a side panel: Esc closes it, the page behind doesn't scroll
  useEffect(() => {
    if (!formOpen) return undefined;
    const esc = (e) => { if (e.key === 'Escape' && !document.querySelector('.dash-modal.is-open, .modal.is-open')) setFormOpen(false); };
    document.addEventListener('keydown', esc);
    const prev = document.body.style.overflow; document.body.style.overflow = 'hidden';
    return () => { document.removeEventListener('keydown', esc); document.body.style.overflow = prev; };
  }, [formOpen]);
  const addrField = useRef(null), fromField = useRef(null), toField = useRef(null), groomSvcField = useRef(null);
  const listRef = useRef(null);
  const walking = svc === 'walking';
  const byPriceList = PRICE_LIST_SVCS.includes(svc); // grooming / training / vet: the provider's prices, no budget here
  const slotted = !!SLOT0[svc]; // walks or visits
  const W = (k, v) => t((walking ? 'dash.req.walk.' : 'dash.req.visit.') + k, v); // the slot texts of this service
  // trainer / vet: the owner writes what they need, specialists within a radius answer (AskFields.jsx)
  const ask = svc === 'training' || svc === 'vetVisit';
  const canPick = (p) => !(walking || svc === 'training') || p.species === 'dog'; // dog walking / dog trainer: dogs only
  const pickable = d.pets.filter(canPick);
  const pet = d.reqPet && pickable.some((p) => p.name === d.reqPet) ? d.reqPet : pickable[0]?.name;
  const petObj = d.pets.find((p) => p.name === pet);
  const species = petObj?.species;

  // Grooming: services from the groomers' list, pet size (groomers price by size), coat / behaviour notes
  const grooming = svc === 'grooming';
  const [groomSvcs, setGroomSvcs] = useState(['bath', 'nails']);
  const [size, setSize] = useState(() => sizeOf(petObj));
  const [sizeTouched, setSizeTouched] = useState(false);
  useEffect(() => { if (!sizeTouched) setSize(sizeOf(petObj)); }, [pet]); // eslint-disable-line react-hooks/exhaustive-deps
  const [flags, setFlags] = useState([]);
  const toggleIn = (list, v) => (list.includes(v) ? list.filter((x) => x !== v) : [...list, v]);

  // Daily checklist for boarding / sitting: starts from a list for the pet's species until the owner edits it
  const [checklist, setChecklist] = useState(() => starterChecklist(species, t));
  const [clTouched, setClTouched] = useState(false);
  useEffect(() => { if (!clTouched) setChecklist(starterChecklist(species, t)); }, [species, t]); // eslint-disable-line react-hooks/exhaustive-deps
  const withChecklist = CHECKLIST_SVCS.includes(svc);

  // "New request" buttons elsewhere scroll to the form
  useEffect(() => {
    if (d.focusRequest && requireReady()) setFormOpen(true);
  }, [d.focusRequest]);

  // Pop-in animation for a freshly published request
  useEffect(() => {
    if (!flashId) return;
    listRef.current?.firstElementChild?.animate(
      [{ transform: 'scale(.96)', opacity: 0 }, { transform: 'none', opacity: 1 }],
      { duration: 400, easing: 'cubic-bezier(.34,1.56,.64,1)' },
    );
  }, [flashId]);

  function onSubmit(e) {
    e.preventDefault();
    if (!requireReady()) return;
    if (ask) return; // AskFields sends itself
    if (grooming && !groomSvcs.length) { flagError(groomSvcField.current); groomSvcField.current.scrollIntoView({ behavior: 'smooth', block: 'center' }); return; }
    // a request is always for one of my pets: without any, add one first
    if (!d.pets.length || !pet) { d.toast(t(d.pets.length ? 'dash.req.needPet' : 'dash.req.addPetFirst')); if (!d.pets.length) d.openModal('pet'); return; }
    if (!from || (!grooming && !to)) { flagError((from ? toField : fromField).current); return; }
    if (!grooming && to < from) { flagError(toField.current); d.toast(t('dash.req.toBeforeFrom')); return; }
    if (walking && !pet) return;
    let walkTimes = null;
    if (slotted) {
      const sorted = [...walks].sort((a, b) => a.t1.localeCompare(b.t1));
      const bad = sorted.findIndex((w) => !w.t1 || !w.t2 || w.t2 <= w.t1);
      const overlap = sorted.findIndex((w, i) => i > 0 && w.t1 < sorted[i - 1].t2);
      if (bad >= 0 || overlap >= 0) {
        setWalkErr(W(bad >= 0 ? 'errTime' : 'errOverlap'));
        flagError(walksRef.current); walksRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' });
        return;
      }
      walkTimes = sorted;
    }
    // a request that starts in the past would expire right away (today + a time that has already gone)
    // (grooming without a time: open until the end of that day)
    const startTime = walkTimes ? walkTimes[0].t1 : grooming ? groomTime || '23:59' : t1;
    if (new Date(from + 'T' + (startTime || '00:00')) <= new Date()) {
      flagError(fromField.current); fromField.current.scrollIntoView({ behavior: 'smooth', block: 'center' });
      d.toast(t('dash.req.pastErr'));
      return;
    }
    if (!String(addr.addr || '').trim()) { flagError(addrField.current); addrField.current.querySelector('input').focus(); return; }
    if (!byPriceList && !negotiable && !okPrice(budget.v, budget.c)) { flagError(budgetField.current); budgetField.current.querySelector('input').focus(); if (Number(budget.v) > 0) d.toast(t('dash.req.budgetMax')); return; }
    const id = d.publishRequest(
      {
        svc, pet: pet || '—', from, to: grooming || (slotted && !walkDays) ? from : to, where, ...requestPlace(addr), notes: notes.trim(),
        // walking / sitting: every walk / visit of the day ("08:00–09:00, 18:00–19:00"), the first one is the start
        time: grooming ? groomTime : walkTimes ? walkTimes.map((w) => `${w.t1}–${w.t2}`).join(', ') : `${t1}–${t2}`,
        ...(walkTimes ? (walking ? { walks: walkTimes } : { visits: walkTimes }) : {}),
        budget: byPriceList || negotiable ? null : Math.round(toEur(Number(budget.v), budget.c) * 100) / 100, budgetKind: byPriceList ? 'price' : 'total',
        ...(grooming ? { services: GROOM_SVCS.filter((k) => groomSvcs.includes(k)), size, flags } : {}),
      },
      withChecklist ? cleanChecklist(checklist) : [],
    );
    setFlashId(id);
    setFormOpen(false);
    setSent({ svc, pet: pet || '', from, to: grooming || (slotted && !walkDays) ? from : to, time: grooming ? groomTime : walkTimes ? walkTimes.map((w) => `${w.t1}–${w.t2}`).join(', ') : `${t1}–${t2}` });
    resetForm();
  }

  // After publishing, the form starts over (the chosen service and pet stay)
  function resetForm() {
    const start = inDays(0);
    setFrom(start);
    setTo(slotted ? start : inDays(3));
    setWalkDays(false);
    setT1('09:00');
    setGroomTime('');
    setT2('18:00');
    setWalks([SLOT0[svc] || SLOT0.sitting]);
    setResetN((n) => n + 1);
    clearWalkErr();
    setWhere(grooming ? 'sitter' : 'home');
    setAddr(profilePlace);
    setAddrTouched(false);
    setBudget({ v: String(eurTo(40, f.currency)), c: f.currency });
    setNegotiable(false);
    setNotes('');
    setNotesTouched(false);
    setGroomSvcs(['bath', 'nails']);
    setSize(sizeOf(petObj));
    setSizeTouched(false);
    setFlags([]);
    setClTouched(false);
    setChecklist(starterChecklist(species, t));
    formRef.current?.querySelectorAll('.is-error').forEach((el) => el.classList.remove('is-error'));
  }

  const list = d.requests.filter((r) => tabOf(r) === d.reqTab);
  // vet cases live in their own store (lib/vet.js): shown here too, newest first above the other requests
  const vetCases = useVetRequests();
  const vetList = vetCases.filter((c) => vetTabOf(c) === d.reqTab);
  const pickSvc = (v) => {
    setSvc(v);
    if (!notesTouched) setNotes(''); // the demo text is about pet sitting; each service gets its own hint
    if (v === 'grooming' && where === 'home') setWhere('sitter'); // grooming usually happens at the salon
    if (SLOT0[v] && v !== svc) { setWalkDays(false); setTo(from); setWalks([SLOT0[v]]); clearWalkErr(); } // walks ↔ visits start over
    if (v === 'walking') { const cur = d.pets.find((p) => p.name === pet); if (cur && cur.species !== 'dog') { const dog = d.pets.find((p) => p.species === 'dog'); if (dog) d.setReqPet(dog.name); } }
  };

  /* Coming from the home page search ("Post a request"): ?svc=&from=&to=&t1=&t2=&pet=&size= fill the form once */
  const [params, setParams] = useSearchParams();
  useEffect(() => {
    const s = params.get('svc');
    if (!s || !FORM_SERVICES.includes(s)) return;
    const okDate = (v) => /^\d{4}-\d{2}-\d{2}$/.test(v || '') && v >= today;
    const okTime = (v) => /^\d{2}:\d{2}$/.test(v || '');
    pickSvc(s);
    if (requireReady()) setFormOpen(true);
    const f1 = okDate(params.get('from')) ? params.get('from') : from;
    const f2 = okDate(params.get('to')) && params.get('to') >= f1 ? params.get('to') : f1;
    setFrom(f1);
    setTo(SLOT0[s] || s === 'grooming' ? f1 : f2);
    if (SLOT0[s] && f2 > f1) { setWalkDays(true); setTo(f2); }
    if (okTime(params.get('t1'))) {
      setT1(params.get('t1'));
      if (s === 'grooming') setGroomTime(params.get('t1'));
      if (SLOT0[s]) { const [h, m] = params.get('t1').split(':').map(Number); const e = `${String(Math.min(23, h + 1)).padStart(2, '0')}:${String(m).padStart(2, '0')}`; setWalks([{ t1: params.get('t1'), t2: e }]); }
    }
    if (okTime(params.get('t2'))) setT2(params.get('t2'));
    const p = params.get('pet');
    if (p && d.pets.some((x) => x.name === p)) d.setReqPet(p);
    if (s === 'grooming' && SIZES.includes(params.get('size'))) { setSize(params.get('size')); setSizeTouched(true); }
    setParams({}, { replace: true }); // filled once; a reload starts a fresh form
  }, [params.get('svc')]); // eslint-disable-line react-hooks/exhaustive-deps

  // Labels that depend on the service ("at the salon" vs "at the sitter's", grooming notes …)
  const L = (key) => reqT(t, svc, key);

  return (
    <section className="dash-view">
      <div className="rqa-head">
        <div>
          <h1 className="dash-h1">{t('dash.nav.requests')}</h1>
          <p className="dash-lead">{t('rqa.lead')}</p>
        </div>
        {d.pets.length > 1 && d.reqTab === 'active' && (
          <div className="rq-filter">
            <button type="button" className={petF === 'all' ? 'is-on' : ''} onClick={() => setPetF('all')}>{t('rq.allPets')}</button>
            {d.pets.map((p) => <button key={p.name} type="button" className={petF === p.name ? 'is-on' : ''} onClick={() => setPetF(p.name)}><img src={p.photos[0]} alt="" />{p.name}</button>)}
          </div>
        )}
      </div>
      {allPros && <MyPros />}
      <div className="rqa-grid">
        <div className="rqa-main">
        <div className="card rqa-compose">
          <div className="rqa-compose__q">
            <span className="tile tile--primary"><Icon name="plus" size="sm" /></span>
            <b>{t('rqa.ask')}</b>
            {formOpen && <button type="button" className="btn btn--line btn--xs" onClick={() => setFormOpen(false)}><Icon name="chevron-up" size="xs" /> {t('rqa.fold')}</button>}
          </div>
          <div className="rqa-svcs">
            {FORM_SERVICES.map((v) => (
              <button key={v} type="button" className={`rqa-svc rqa-k-${v}${formOpen && svc === v ? ' is-on' : ''}`} aria-pressed={formOpen && svc === v} onClick={() => openForm(v)}>
                <span className="rqa-ic"><Icon name={SERVICES[v].icon} /></span>{f.svcName(v)}
              </button>
            ))}
          </div>
        {formOpen && createPortal(<><div className="rqa-shade" onClick={() => setFormOpen(false)} /><aside className="rqa-drawer" role="dialog" aria-modal="true" aria-label={t('dash.req.new')}><form className="dash-req-form rqa-form" ref={formRef} noValidate onSubmit={onSubmit}>
          <div className={`rqa-form__h rqa-k-${svc}`}>
            <span className="rqa-ic"><Icon name={SERVICES[svc]?.icon || 'plus'} /></span>
            <span><small>{t('dash.req.new')}</small><b>{f.svcName(svc)}</b></span>
            <button type="button" className="icon-btn icon-btn--plain" aria-label={t('rqa.fold')} onClick={() => setFormOpen(false)}><Icon name="x" size="sm" /></button>
          </div>

          <div>
            <p className="dash-label">{t('dash.req.which')}</p>
            <div className="dash-chips">
              {d.pets.map((p) => (
                <button key={p.name} type="button" className="chip" aria-pressed={p.name === pet} onClick={() => d.setReqPet(p.name)}
                  disabled={!canPick(p)} title={canPick(p) ? undefined : t('dash.req.walk.dogsOnly')}>
                  <img src={p.photos[0]} alt="" /> {p.name} {SPECIES[p.species]}
                </button>
              ))}
            </div>
            {walking && !pickable.length && <p className="field-err" style={{ display: 'block' }}>{t('dash.req.walk.noDog')}</p>}
            {svc === 'training' && <p className="muted" style={{ fontSize: '.75rem', marginTop: '.35rem' }}>{t('ask.dogsOnly')}</p>}
          </div>

          {ask ? <AskFields key={svc} svc={svc} pet={petObj} /> : <>

          {grooming && (
            <>
              <div ref={groomSvcField} className="req-groom-svcs">
                <p className="dash-label">{t('dash.req.groom.svcs')}</p>
                <div className="dash-chips">
                  {GROOM_SVCS.map((k) => (
                    <button key={k} type="button" className="chip" aria-pressed={groomSvcs.includes(k)}
                      onClick={() => { setGroomSvcs((s) => toggleIn(s, k)); groomSvcField.current.classList.remove('is-error'); }}>
                      {groomSvcs.includes(k) && <Icon name="check" size="xs" />} {t('gr.svc.' + k)}
                    </button>
                  ))}
                </div>
                <p className="field-err req-groom-svcs__err">{t('dash.req.groom.svcsErr')}</p>
              </div>
              <div>
                <p className="dash-label">{t('dash.req.groom.size')}</p>
                <div className="dash-chips">
                  {SIZES.map((s) => (
                    <button key={s} type="button" className="chip" aria-pressed={size === s} onClick={() => { setSize(s); setSizeTouched(true); }}>{t('gr.size.' + s)}</button>
                  ))}
                </div>
                {petObj?.weight != null && !sizeTouched && <p className="muted" style={{ fontSize: '.75rem', marginTop: '.35rem' }}>{t('dash.req.groom.sizeAuto', { pet: petObj.name, kg: f.num(petObj.weight) })}</p>}
              </div>
              <div>
                <p className="dash-label">{t('dash.req.groom.flags')}</p>
                <div className="dash-chips">
                  {GROOM_FLAGS.map((k) => (
                    <button key={k} type="button" className="chip chip--sm" aria-pressed={flags.includes(k)} onClick={() => setFlags((x) => toggleIn(x, k))}>
                      {flags.includes(k) && <Icon name="check" size="xs" />} {t('dash.req.groom.flag.' + k)}
                    </button>
                  ))}
                </div>
              </div>
            </>
          )}

          <div>
            <p className="dash-label">{t('dash.req.when')}</p>
            {grooming ? (
              // one visit: a date and the time the owner would like to come
              <div className="dash-grid-2">
                <div className="field" ref={fromField}><Icon name="calendar-days" /><div className="field__body"><label htmlFor="reqFrom">{t('dash.req.groom.date')}</label>
                  <input id="reqFrom" type="date" min={today} value={from} onChange={(e) => { const v = e.target.value; setFrom(v); if (to < v) setTo(v); }} /></div></div>
                <div className="field"><Icon name="clock" /><div className="field__body"><label htmlFor="reqT1">{t('dash.req.groom.time')} <small className="muted">· {t('dash.req.optional')}</small></label>
                  <input id="reqT1" type="time" step="900" value={groomTime} onChange={(e) => setGroomTime(e.target.value)} /></div>
                  {groomTime && <button type="button" className="icon-btn icon-btn--plain" aria-label={t('dash.req.groom.anyTime')} title={t('dash.req.groom.anyTime')} onClick={() => setGroomTime('')}><Icon name="x" size="sm" /></button>}
                </div>
                <p className="muted dash-span-2" style={{ fontSize: '.75rem', margin: 0 }}>{groomTime ? t('dash.req.groom.timeHint') : t('dash.req.groom.anyTimeHint')}</p>
              </div>
            ) : (
              <>
                <div className="dash-grid-2">
                  <div className="field" ref={fromField}><Icon name="calendar-days" /><div className="field__body">
                    <label htmlFor="reqFrom">{slotted && !walkDays ? t('dash.req.groom.date') : t('search.from')}</label>
                    <input id="reqFrom" type="date" min={today} value={from} onChange={(e) => { const v = e.target.value; setFrom(v); if (to < v || (slotted && !walkDays)) setTo(v); }} /></div></div>
                  {slotted && !walkDays ? (
                    // one day by default; a last day only when the walks / visits go on for several days
                    <button type="button" className="btn btn--soft btn--sm req-addday" onClick={() => { setWalkDays(true); if (to <= from) { const n = new Date(from + 'T00:00'); n.setDate(n.getDate() + 1); setTo(ymd(n)); } }}>
                      <Icon name="plus" size="xs" /> {t('dash.req.walk.addDay')}
                    </button>
                  ) : (
                    <div className="req-lastday">
                      <div className="field" ref={toField}><Icon name="calendar-check" /><div className="field__body"><label htmlFor="reqTo">{slotted ? t('dash.req.walk.lastDay') : t('search.to')}</label>
                        <input id="reqTo" type="date" min={from || today} value={to} onChange={(e) => { setTo(e.target.value); toField.current?.classList.remove('is-error'); }} /></div></div>
                      {slotted && (
                        <button type="button" className="icon-btn icon-btn--plain" aria-label={t('dash.req.walk.oneDay')} title={t('dash.req.walk.oneDay')}
                          onClick={() => { setWalkDays(false); setTo(from); }}><Icon name="x" size="sm" /></button>
                      )}
                    </div>
                  )}
                  {!slotted && (
                    <>
                      <div className="field"><Icon name="clock" /><div className="field__body"><label htmlFor="reqT1">{t('dash.req.start')}</label>
                        <input id="reqT1" type="time" value={t1} onChange={(e) => setT1(e.target.value)} /></div></div>
                      <div className="field"><Icon name="clock-4" /><div className="field__body"><label htmlFor="reqT2">{t('dash.req.end')}</label>
                        <input id="reqT2" type="time" value={t2} onChange={(e) => setT2(e.target.value)} /></div></div>
                    </>
                  )}
                </div>
                {slotted && (
                  // several walks / visits a day: add / remove, each with start and end
                  <div className="req-walks" ref={walksRef}>
                    <p className="dash-label" style={{ marginTop: '.75rem' }}>{W('title')}</p>
                    {walks.map((w, i) => (
                      <div key={i} className="req-walk">
                        <span className="req-walk__n">{W('n', { n: i + 1 })}</span>
                        <div className="field"><Icon name="clock" /><div className="field__body"><label htmlFor={'walkT1' + i}>{t('dash.req.start')}</label>
                          <input id={'walkT1' + i} type="time" step="900" value={w.t1} onChange={(e) => setWalk(i, 't1', e.target.value)} /></div></div>
                        <div className="field"><Icon name="clock-4" /><div className="field__body"><label htmlFor={'walkT2' + i}>{t('dash.req.end')}</label>
                          <input id={'walkT2' + i} type="time" step="900" value={w.t2} onChange={(e) => setWalk(i, 't2', e.target.value)} /></div></div>
                        <button type="button" className="icon-btn icon-btn--plain req-walk__x" aria-label={W('remove')} title={W('remove')}
                          disabled={walks.length === 1} onClick={() => removeWalk(i)}><Icon name="x" size="sm" /></button>
                      </div>
                    ))}
                    {walkErr && <p className="field-err" style={{ display: 'block' }}>{walkErr}</p>}
                    {walks.length < 6 && (
                      <button type="button" className="btn btn--soft btn--xs" onClick={addWalk}><Icon name="plus" size="xs" /> {W('add')}</button>
                    )}
                    <p className="muted" style={{ fontSize: '.75rem', marginTop: '.4rem' }}>{W('hint', { n: walks.length })}</p>
                  </div>
                )}
              </>
            )}
          </div>

          <div>
            <p className="dash-label">{t('dash.req.where')}</p>
            {FIXED_WHERE[svc] ? <p className="dash-where-fixed"><Icon name={SERVICES[svc].icon} size="xs" /> <span>{t('svc.' + svc + '.desc')}</span></p> : (
              <div className="dash-where">
                {['home', 'sitter'].map((v) => (
                  <label key={v} className="dash-opt">
                    <input type="radio" name="where" value={v} checked={where === v} onChange={() => setWhere(v)} />{' '}
                    <span><b>{L(v)}</b><small>{L(v + 'D')}</small></span>
                  </label>
                ))}
              </div>
            )}
            <div style={{ marginTop: '.75rem' }}>
              <AddressPicker id="req" value={addr} near={profilePlace.geo} country={profilePlace.country || undefined}
                streetLabel={grooming && where === 'sitter' ? 'dash.req.groom.addrSalon' : 'dash.req.address'} privacy="owner"
                fieldRef={(k, el) => { if (k === 'addr') addrField.current = el; }}
                onChange={(patch) => { setAddr((x) => ({ ...x, ...patch })); setAddrTouched(true); addrField.current?.classList.remove('is-error'); }} />
            </div>
          </div>

          {byPriceList ? (
            <p className="dash-where-fixed"><Icon name="wallet" size="xs" /> <span>{t('dash.req.byPriceList')}</span></p>
          ) : (
          <div>
            <div className="dash-budget">
              <p className="dash-label" style={{ margin: 0 }}>{t('dash.req.budget')}</p>
              <b>{negotiable ? t('dash.req.negotiable') : Number(budget.v) > 0 ? f.budget(toEur(Number(budget.v), budget.c), 'total') : '—'}</b>
            </div>
            <div className="req-budget">
              <div className={`field${negotiable ? ' is-off' : ''}`} ref={budgetField}><Icon name="wallet" /><div className="field__body">
                <label htmlFor="reqBudget">{t('dash.req.amount')}, {curSymbol(f.currency)}</label>
                <input id="reqBudget" type="number" min="1" step="any" inputMode="decimal" disabled={negotiable} value={budgetShown}
                  onChange={(e) => { setBudget({ v: e.target.value, c: f.currency }); budgetField.current.classList.remove('is-error'); }} />
              </div></div>
            </div>
            <p className="muted" style={{ fontSize: '.75rem', margin: '.4rem 0 .2rem' }}>{t('dash.req.budgetHint')}</p>
            <label className="dash-check"><input type="checkbox" checked={negotiable} onChange={(e) => setNegotiable(e.target.checked)} /> <span>{L('negotiableCheck')}</span></label>
          </div>
          )}

          <div className="field field--top"><Icon name="notebook-pen" /><div className="field__body"><label htmlFor="reqNotes">{L('notes')}</label>
            <textarea id="reqNotes" rows="3" placeholder={L('notesPh')} value={notes} onChange={(e) => { setNotes(e.target.value); setNotesTouched(true); }} /></div></div>

          {withChecklist && (
            <div>
              <p className="dash-cl-head"><span className="tile tile--accent"><Icon name="clipboard-check" size="sm" /></span> <span>{t('dash.cl.title')}</span></p>
              <p className="muted" style={{ fontSize: '.8rem', marginBottom: '.6rem' }}>{t('dash.cl.lead')}</p>
              <ChecklistEditor items={checklist} species={species} days={stayDays(from, to)} idPrefix="reqCl" onChange={(v) => { setChecklist(v); setClTouched(true); }} />
            </div>
          )}

          <div className="dash-req-form__foot">
            <p><Icon name="shield-check" size="xs" /> <span>{t('dash.req.payNote')}</span></p>
            <button type="submit" className="btn btn--primary btn--lg"><span>{t('dash.req.publish')}</span> <Icon name="send" size="sm" /></button>
          </div>
          </>}
        </form></aside></>, document.body)}
        </div>

        {d.reqTab === 'active'
          ? <ActiveA list={petF === 'all' ? list : list.filter((r) => r.pet === petF)} vetList={petF === 'all' ? vetList : vetList.filter((c) => c.pet?.name === petF)} listRef={listRef} onNew={() => openForm()} />
          : (
            <div className={`rqa-hist rqa-hist--${d.reqTab}`}>
              <div className="rqa-sec">
                <button type="button" className="btn btn--line btn--xs" onClick={() => d.setReqTab('active')}><Icon name="arrow-left" size="xs" /> {t('rqa.back')}</button>
                <h2>{t('dash.tab.' + d.reqTab)}</h2><span className="rqa-sec__line" />
              </div>
              {(list.length || vetList.length) ? <HistoryList key={d.reqTab} list={list} vetList={vetList} listRef={listRef} />
                : <p className="dash-empty" ref={listRef}>{t('dash.empty.' + d.reqTab)}</p>}
            </div>
          )}
        </div>

        <aside className="rqa-aside">
          <ProsBox onAll={() => setAllPros((x) => !x)} all={allPros} />
          <div className="card rqa-box">
            <h4>{t('rqa.history')}</h4>
            {TABS.map((tab) => (
              <button key={tab} type="button" className={`rqa-hrow${d.reqTab === tab ? ' is-on' : ''}`} onClick={() => d.setReqTab(tab)}>
                <Icon name={tab === 'active' ? 'clipboard-list' : tab === 'past' ? 'check-check' : 'x-circle'} size="sm" />
                <span>{t('dash.tab.' + tab)}</span>
                <b>{d.requests.filter((r) => tabOf(r) === tab).length + vetCases.filter((c) => vetTabOf(c) === tab).length}</b>
              </button>
            ))}
          </div>
        </aside>
      </div>
      <SentModal sent={sent} onClose={() => { setSent(null); listRef.current?.firstElementChild?.scrollIntoView({ behavior: 'smooth', block: 'center' }); }} />
    </section>
  );
}

/* "My providers": favourites and people I booked / chat with — open the profile or offer them a job directly.
   Someone known in person is found by their personal code in the top search. */
function MyPros() {
  const f = useFmt();
  const d = useDash();
  const { t } = f;
  // All / Favourites only
  const [onlyFavs, setOnlyFavs] = useState(false);
  const favCount = d.myPros.filter((p) => p.fav).length;
  const shown = onlyFavs ? d.myPros.filter((p) => p.fav) : d.myPros;
  return (
    <section className="card card--line dash-mypros" aria-labelledby="myProsTitle">
      <div className="dash-mypros__head">
        <h2 id="myProsTitle" className="dash-h2"><Icon name="heart" size="sm" /> {t('dash.mypros.title')}</h2>
        <p className="muted"><Icon name="search" size="xs" /> {t('dash.mypros.hint')}</p>
      </div>
      {d.myPros.length > 0 && (
        <div className="dash-chips" role="radiogroup" aria-label={t('dash.mypros.title')}>
          <button type="button" role="radio" className="chip chip--sm" aria-checked={!onlyFavs} aria-pressed={!onlyFavs} onClick={() => setOnlyFavs(false)}>
            {t('dash.mypros.all')} <span className="dash-tabs__n">{d.myPros.length}</span>
          </button>
          <button type="button" role="radio" className="chip chip--sm" aria-checked={onlyFavs} aria-pressed={onlyFavs} onClick={() => setOnlyFavs(true)}>
            <Icon name="heart" size="xs" /> {t('dash.mypros.favs')} <span className="dash-tabs__n">{favCount}</span>
          </button>
        </div>
      )}
      {shown.length ? (
        <div className="dash-mypros__list">
          {shown.map((p) => (
            <article key={p.slug} className="dash-mypro">
              <button type="button" className="dash-mypro__who" onClick={() => d.openProfile({ slug: p.slug })} aria-label={t('dash.msg.profile') + ': ' + p.name}>
                <span className="dash-ava"><img src={p.img} alt="" />{p.fav && <span className="dash-mypro__fav"><Icon name="heart" size="xs" /></span>}</span>
                <span className="dash-mypro__txt">
                  <b>{p.name}</b>
                  <small>{t('prole.' + p.roleKey)}</small>
                  <small>★ {f.rating(p.rating)}{p.done ? ' · ' + t('dash.pro.doneN', { n: p.done }) : ''}</small>
                </span>
              </button>
              {/* favourites: a filled heart, always first in the list */}
              <button type="button" className={`icon-btn icon-btn--plain dash-fav dash-mypro__favbtn${p.fav ? ' is-fav' : ''}`} aria-pressed={p.fav}
                aria-label={t(p.fav ? 'dash.fav.remove' : 'dash.fav.add') + ': ' + p.name} title={t(p.fav ? 'dash.fav.remove' : 'dash.fav.add')} onClick={() => d.toggleFav(p)}>
                <Icon name="heart" size="sm" />
              </button>
              <button type="button" className="icon-btn icon-btn--plain dash-mypro__del" aria-label={t('dash.delPro.btn', { name: p.name })} title={t('dash.delPro.confirm')} onClick={() => d.openRemovePro(p.slug)}>
                <Icon name="trash-2" size="sm" />
              </button>
              <button type="button" className="btn btn--soft btn--xs btn--block" disabled={!p.svcs.length} onClick={() => d.openInvite(p.slug)}>
                <Icon name="calendar-plus" size="xs" /> {t('dash.inv.offer')}
              </button>
            </article>
          ))}
        </div>
      ) : <p className="muted" style={{ fontSize: '.875rem' }}>{t(onlyFavs ? 'dash.mypros.noFavs' : 'dash.mypros.empty')}</p>}
    </section>
  );
}

/* Variant A aside: my providers as faces (open the profile), "offer a job" under each; "all" opens the full list */
function ProsBox({ onAll, all }) {
  const d = useDash();
  const { t } = useFmt();
  const top = [...d.myPros].sort((a, b) => Number(!!b.fav) - Number(!!a.fav)).slice(0, 8);
  return (
    <div className="card rqa-box">
      <h4>{t('dash.mypros.title')} {d.myPros.length > 0 && <button type="button" onClick={onAll}>{all ? t('rqa.hidePros') : t('rqa.allPros', { n: d.myPros.length })}</button>}</h4>
      {top.length ? (
        <div className="rqa-pros">
          {top.map((p) => (
            <div key={p.slug} className="rqa-pro">
              <button type="button" onClick={() => d.openProfile({ slug: p.slug })} title={p.name}>
                <span className="rqa-pro__img"><img src={p.img} alt="" />{p.fav && <i><Icon name="heart" size="xs" /></i>}</span>
                <b>{p.name.split(' ')[0]}</b>
              </button>
              <button type="button" className="rqa-pro__inv" disabled={!p.svcs.length} onClick={() => d.openInvite(p.slug)} title={t('dash.inv.offer')} aria-label={t('dash.inv.offer') + ': ' + p.name}>
                <Icon name="calendar-plus" size="xs" />
              </button>
            </div>
          ))}
        </div>
      ) : <p className="muted" style={{ fontSize: '.8rem' }}>{t('dash.mypros.empty')}</p>}
      <p className="rqa-hint"><Icon name="search" size="xs" /> {t('dash.mypros.hint')}</p>
    </div>
  );
}

/* Variant A: what waits for me as big cards, then the booked ones as a schedule by day (a compact row opens the full card),
   then what waits for an answer */
function ActiveA({ list, vetList, listRef, onNew }) {
  const d = useDash();
  const f = useFmt();
  const { t } = f;
  const title = useCaseTitle();
  const [open, setOpen] = useState(null);
  const groupOfReq = (r) => {
    const inv = r.status === 'invited' && r.offerId ? d.marketOffer?.(r.offerId) : null;
    if (inv?.askPick && !inv.pick) return 'need';
    return groupOf(r) || 'wait';
  };
  const hm = (ms) => new Date(ms).toTimeString().slice(0, 5);
  const items = [
    ...vetList.map((c) => {
      const at = c.booking?.slot ? new Date(c.booking.slot).getTime() : c.createdAt;
      return { key: 'vet-' + c.id, g: vetGroup(c), at, timed: !!c.booking?.slot, svc: 'vetVisit', pet: c.pet?.name, who: c.clinic, sub: c.text ? `“${c.text}”` : '',
        pill: <span className="pill pill--accent">{title(c)}</span>, el: <VetReqCard c={c} /> };
    }),
    ...list.map((r) => {
      const who = sitterOf(r)?.name || r.invitePro?.name || '';
      const multi = r.to && r.to !== r.from;
      return { key: r.id, g: groupOfReq(r), at: reqStart(r).getTime(), timed: !!r.time, svc: r.svc, pet: r.pet, who,
        sub: multi ? f.dateRange?.(r.from, r.to) || `${f.shortDate(r.from)} – ${f.shortDate(r.to)}` : '', pill: <StatusPill r={r} />, el: <ReqCard r={r} /> };
    }),
  ].sort((a, b) => a.at - b.at);
  const need = items.filter((x) => x.g === 'need');
  const ok = items.filter((x) => x.g === 'ok');
  const wait = items.filter((x) => x.g === 'wait');
  const days = [];
  ok.forEach((x) => { const k = ymd(new Date(x.at)); if (days[days.length - 1]?.k !== k) days.push({ k, rows: [] }); days[days.length - 1].rows.push(x); });
  const wd = new Intl.DateTimeFormat(f.locale, { weekday: 'short' });
  const Row = ({ x }) => (
    <div className={`rqa-rowwrap rqa-k-${x.svc}${open === x.key ? ' is-open' : ''}`}>
      <button type="button" className="rqa-row" aria-expanded={open === x.key} onClick={() => setOpen(open === x.key ? null : x.key)}>
        <span className="rqa-row__t">{x.timed ? hm(x.at) : '—'}</span>
        <span className={`rqa-ic rqa-k-${x.svc}`}><Icon name={SERVICES[x.svc]?.icon || 'paw-print'} size="sm" /></span>
        <span className="rqa-row__m"><b>{f.svcName(x.svc)}{x.pet ? ` · ${x.pet}` : ''}</b><small>{[x.who, x.sub].filter(Boolean).join(' · ')}</small></span>
        {x.pill}
        <Icon name="chevron-down" size="sm" className="rqa-row__chev" />
      </button>
      {open === x.key && <div className="rqa-row__card">{x.el}</div>}
    </div>
  );
  if (!items.length) return <div className="rqa-empty" ref={listRef}><Icon name="calendar-plus" /><p>{t('rqa.empty')}</p><button type="button" className="btn btn--primary btn--sm" onClick={onNew}>{t('dash.req.new')}</button></div>;
  return (
    <div ref={listRef} className="rqa-active">
      {need.length > 0 && (
        <section>
          <div className="rqa-sec rqa-sec--need"><i /><h2>{t('rq.g.need')}</h2><em>{need.length}</em><span className="rqa-sec__line" /></div>
          <div className="rqa-need">{need.map((x) => <div key={x.key} className={`rqa-need__card rqa-k-${x.svc}`}>{x.el}</div>)}</div>
        </section>
      )}
      {days.length > 0 && (
        <section>
          <div className="rqa-sec rqa-sec--ok"><i /><h2>{t('rqa.sched')}</h2><em>{ok.length}</em><span className="rqa-sec__line" /></div>
          <div className="rqa-tl">
            {days.map((g) => (
              <div key={g.k} className="rqa-day">
                <div className="rqa-day__d"><b>{new Date(g.k + 'T12:00').getDate()}</b><small>{wd.format(new Date(g.k + 'T12:00'))}{g.k === f.TODAY ? ' · ' + t('dash.today') : g.k === ymd(new Date(Date.now() + 864e5)) ? ' · ' + t('rqa.tomorrow') : ''}</small></div>
                <div className="rqa-day__list">{g.rows.map((x) => <Row key={x.key} x={x} />)}</div>
              </div>
            ))}
          </div>
        </section>
      )}
      {wait.length > 0 && (
        <section>
          <div className="rqa-sec rqa-sec--wait"><i /><h2>{t('rq.g.wait')}</h2><em>{wait.length}</em><span className="rqa-sec__line" /></div>
          <p className="rqa-sec__sub">{t('rq.h.wait')}</p>
          <div className="rqa-waitlist">{wait.map((x) => <Row key={x.key} x={x} />)}</div>
        </section>
      )}
    </div>
  );
}

/* "Request sent": what was sent and what happens next, closed with OK (then the new request is shown in the list) */
function SentModal({ sent, onClose }) {
  const f = useFmt();
  const { t } = f;
  const last = useRef(null);
  if (sent) last.current = sent; // keep the text while the dialog animates closed
  const s = last.current;
  const S = (key) => reqT(t, s.svc, 'sent.' + key);
  return (
    <Modal open={!!sent} onClose={onClose} labelledBy="sentTitle" panelClass="dash-modal__panel--sm">
      {s && (
        <div className="dash-modal__body sent">
          <span className="sent__icon"><Icon name="send" /></span>
          <h2 id="sentTitle">{t('dash.sent.title')}</h2>
          <p className="muted">{((x) => { const k = x.indexOf(' — '); const rest = k >= 0 ? x.slice(k + 3) : x; return rest.charAt(0).toUpperCase() + rest.slice(1); })(reqT(t, s.svc, 'published'))}</p>
          <div className="dash-summary sent__sum">
            <span className="tile tile--accent"><Icon name={SERVICES[s.svc]?.icon || 'paw-print'} size="sm" /></span>
            <div><b>{f.svcName(s.svc)}{s.pet && s.pet !== '—' ? ` · ${s.pet}` : ''}</b><small>{f.dateRange(s.from, s.to || s.from)}{s.time ? `, ${s.time}` : ''}</small></div>
          </div>
          <div className="sent__next">
            <p className="dash-label">{t('dash.sent.next')}</p>
            <ol>
              <li><Icon name="bell-ring" size="xs" /> {S('s1')}</li>
              <li><Icon name="clipboard-check" size="xs" /> {S('s2')}</li>
              <li><Icon name="lock" size="xs" /> {t('dash.sent.s3')}</li>
            </ol>
          </div>
          <button type="button" className="btn btn--primary sent__ok" onClick={onClose}>{t('dash.sent.ok')}</button>
        </div>
      )}
    </Modal>
  );
}

/* Active requests sorted by who has to move: me (choose / confirm / pick a time), someone else (answers, the salon
   confirming), or nobody (booked). Filter chips with counts on top; each group folds; booked ones go by date */
const GROUPS = ['need', 'wait', 'ok'];
const vetGroup = (c) => (c.status === 'est' || (c.status === 'closed' && c.settle?.need && !c.settle?.confirmedAt) ? 'need' : c.status === 'new' ? 'wait' : 'ok');
function ActiveGroups({ list, vetList, listRef }) {
  const d = useDash();
  const { t } = useFmt();
  const [only, setOnly] = useState('all');
  // which groups are folded: remembered per account
  const foldKey = `petpals:u:${d.uid}:reqFolded`;
  const [folded, setFoldedRaw] = useState(() => ls.get(foldKey, {}));
  const setFolded = (fn) => setFoldedRaw((x) => { const v = fn(x); ls.set(foldKey, v); return v; });
  const groupOfReq = (r) => {
    // a direct offer where the salon asked me to choose another time: it's on me now
    const inv = r.status === 'invited' && r.offerId ? d.marketOffer?.(r.offerId) : null;
    if (inv?.askPick && !inv.pick) return 'need';
    return groupOf(r) || 'wait';
  };
  const items = [
    ...vetList.map((c) => ({ key: 'vet-' + c.id, g: vetGroup(c), at: c.booking?.slot ? new Date(c.booking.slot).getTime() : c.createdAt, el: <VetReqCard key={'vet-' + c.id} c={c} /> })),
    ...list.map((r) => ({ key: r.id, g: groupOfReq(r), at: reqStart(r).getTime(), el: <ReqCard key={r.id} r={r} /> })),
  ].sort((a, b) => a.at - b.at);
  const count = (g) => items.filter((x) => x.g === g).length;
  const shown = only === 'all' ? GROUPS : [only];
  return (
    <>
      <div className="rq-filter" role="toolbar">
        <button type="button" className={only === 'all' ? 'is-on' : ''} onClick={() => setOnly('all')}>{t('rq.all')} <b>{items.length}</b></button>
        {GROUPS.map((g) => (
          <button key={g} type="button" disabled={!count(g)} className={`rq-${g}${only === g ? ' is-on' : ''}`} onClick={() => setOnly(only === g ? 'all' : g)}>
            <i /> {t('rq.g.' + g)} <b>{count(g)}</b>
          </button>
        ))}
      </div>
      <div className="rq-groups" ref={listRef}>
        {shown.map((g) => {
          const rows = items.filter((x) => x.g === g);
          if (!rows.length) return null;
          const closed = only === 'all' && folded[g];
          return (
            <section key={g} className={`rq-group rq-${g}${closed ? ' is-folded' : ''}`}>
              <button type="button" className="rq-group__head" aria-expanded={!closed} onClick={() => setFolded((x) => ({ ...x, [g]: !x[g] }))}>
                <i />
                <span><b>{t('rq.g.' + g)}</b> <small>{t('rq.h.' + g)}</small></span>
                <em>{rows.length}</em>
                {only === 'all' && <Icon name="chevron-down" size="sm" className="rq-group__chev" />}
              </button>
              {!closed && <div className="dash-list dash-list--stack">{rows.map((x) => x.el)}</div>}
            </section>
          );
        })}
      </div>
    </>
  );
}

/* Finished / cancelled requests: they only pile up — newest first, by month, filters by pet and service,
   the latest few shown and the rest behind "Show N more" */
function HistoryList({ list, vetList, listRef }) {
  const d = useDash();
  const f = useFmt();
  const { t } = f;
  const [pet, setPet] = useState('all');
  const [svc, setSvc] = useState('all');
  const all = [
    ...vetList.map((c) => ({ key: 'vet-' + c.id, pet: c.pet?.name, svc: 'vetVisit', at: c.booking?.slot ? new Date(c.booking.slot).getTime() : c.createdAt, el: <VetReqCard key={'vet-' + c.id} c={c} /> })),
    ...list.map((r) => ({ key: r.id, pet: r.pet, svc: r.svc, at: reqStart(r).getTime(), el: <ReqCard key={r.id} r={r} /> })),
  ].sort((a, b) => b.at - a.at);
  const pets = [...new Set(all.map((x) => x.pet).filter(Boolean))];
  const svcs = [...new Set(all.map((x) => x.svc).filter(Boolean))];
  const items = all.filter((x) => (pet === 'all' || x.pet === pet) && (svc === 'all' || x.svc === svc));
  const more = useShowMore(items, 6);
  const month = (ms) => new Intl.DateTimeFormat(f.locale, { month: 'long', year: 'numeric' }).format(new Date(ms));
  const groups = [];
  more.rows.forEach((x) => { const m = month(x.at); if (groups[groups.length - 1]?.m !== m) groups.push({ m, rows: [] }); groups[groups.length - 1].rows.push(x); });
  return (
    <>
      {all.length > 3 && (
        <div className="rq-hfilter">
          {pets.length > 1 && (
            <div className="rq-filter">
              <button type="button" className={pet === 'all' ? 'is-on' : ''} onClick={() => setPet('all')}>{t('rq.allPets')}</button>
              {pets.map((n) => {
                const img = d.pets.find((p) => p.name === n)?.photos?.[0];
                return <button key={n} type="button" className={pet === n ? 'is-on' : ''} onClick={() => setPet(n)}>{img && <img src={img} alt="" />}{n}</button>;
              })}
            </div>
          )}
          {svcs.length > 1 && (
            <select className="rq-svc" value={svc} onChange={(e) => setSvc(e.target.value)} aria-label={t('rq.svc')}>
              <option value="all">{t('rq.allSvcs')}</option>
              {svcs.map((k) => <option key={k} value={k}>{f.svcName(k)}</option>)}
            </select>
          )}
        </div>
      )}
      <div className="rq-groups" ref={listRef}>
        {items.length ? groups.map((g) => (
          <section key={g.m} className="rq-month">
            <h3 className="rq-month__head">{g.m}</h3>
            <div className="dash-list dash-list--stack">{g.rows.map((x) => x.el)}</div>
          </section>
        )) : <p className="dash-empty">{t('rq.noMatch')}</p>}
        <ShowMore more={more} className="btn btn--line btn--sm rq-more" />
      </div>
    </>
  );
}
