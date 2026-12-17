/* Owner ↔ vet clinic dialogs: describe the problem (instead of picking a service from a price list),
   sign a clinic's plan online, buy partner pet insurance through the clinic. */
import { requireReady } from '../../../components/ReadyGate.jsx';
import { useEffect, useMemo, useRef, useState } from 'react';
import Icon from '../../../components/Icon.jsx';
import Modal from '../../../components/Modal.jsx';
import { useDash, useFmt } from '../shared.jsx';
import { INS_TIERS, ask, bookFollowUp, buyPolicy, clinicName, clinicOf, itemName, planName, readVet, signContract, useVet } from '../../../lib/vet.js';
import { freeTimes, slotFree, slotLen } from '../../groomer/availability.js';
import { ageOf, readImages, unsplash, ymd } from '../../../lib/utils.js';

const URG = ['today', 'days', 'none'];
/** What the clinic gets to know about the pet */
export const petCard = (p) => ({
  name: p.name, species: p.species, breed: p.breed || '', img: p.photos?.find((x) => x) || unsplash('photo-1543466835-00a7907e9de1', 200),
  age: ageOf(p.birth)?.years != null ? String(ageOf(p.birth).years) : '', health: p.health || '', vacc: p.vacc || '',
});
const useKeep = (target) => { const r = useRef(null); if (target) r.current = target; return r.current; };

function PetPick({ pets, value, onChange, note }) {
  return (
    <div className="vt-petpick">
      {pets.map((p, i) => (
        <button key={p.name + i} type="button" aria-pressed={value === i} onClick={() => onChange(i)}>
          <img src={petCard(p).img} alt="" />{p.name}{note?.(p) && <span className="pill pill--accent">{note(p)}</span>}
        </button>
      ))}
    </div>
  );
}

/* ---------- "What happened?" ---------- */
export function AskModal({ target }) {
  const d = useDash();
  const f = useFmt();
  const { t } = f;
  const x = useKeep(target);
  const [pet, setPet] = useState(0);
  const [text, setText] = useState('');
  const [photos, setPhotos] = useState([]);
  const [urg, setUrg] = useState('days');
  const [err, setErr] = useState('');
  useEffect(() => { if (target) { setPet(target.pet ?? 0); setText(''); setPhotos([]); setUrg('days'); setErr(''); } }, [target]);
  if (!x) return null;
  const name = clinicName(x.clinicId);
  const prof = clinicOf(x.clinicId).profile;

  function send() {
    if (!d.pets.length) { setErr(t('vet.o.noPets')); return; }
    if (text.trim().length < 10) { setErr(t('vet.o.textErr')); return; }
    if (!requireReady()) return;
    ask({ clinicId: x.clinicId, ownerId: d.uid, pet: petCard(d.pets[pet]), text, photos, urgency: urg });
    d.closeModal();
    d.go('overview');
    d.toast(t('vet.o.sent', { name }));
  }
  return (
    <Modal open={!!target} onClose={d.closeModal} labelledBy="vtAskT">
      <div className="dash-modal__head">
        <div><h2 id="vtAskT">{t('vet.o.askT')}</h2><p className="muted" style={{ fontSize: '.85rem' }}>{name}</p></div>
        <button type="button" className="icon-btn icon-btn--plain" data-close aria-label={t('dash.close')}><Icon name="x" /></button>
      </div>
      <div className="dash-modal__body vt-stack">
        {d.pets.length ? <PetPick pets={d.pets} value={pet} onChange={setPet} /> : <p className="vt-err">{t('vet.o.noPets')}</p>}
        <label className="vt-field"><span>{t('vet.o.what')}</span>
          <textarea className="vt-area" rows={4} value={text} onChange={(e) => setText(e.target.value)} placeholder={t('vet.o.whatPh')} /></label>
        <div className="vt-field"><span>{t('vet.o.photos')}</span>
          <div className="vt-upl">
            {photos.map((p, i) => <span key={i}><img src={p} alt="" /><button type="button" aria-label={t('vet.e.remove')} onClick={() => setPhotos(photos.filter((_, k) => k !== i))}><Icon name="x" size="xs" /></button></span>)}
            {photos.length < 3 && <label className="vt-upl__add"><Icon name="camera" /><input type="file" accept="image/*" multiple hidden onChange={async (e) => { const u = await readImages(e.target.files, 3 - photos.length, 900); setPhotos((ps) => [...ps, ...u]); e.target.value = ''; }} /></label>}
          </div>
        </div>
        <div className="vt-field"><span>{t('vet.o.urgent')}</span>
          <div className="vt-urg">{URG.filter((k) => k !== 'today' || prof.urgent).map((k) => <button key={k} type="button" aria-pressed={urg === k} className={k === 'today' ? 'is-red' : ''} onClick={() => setUrg(k)}>{t('vet.urg.' + k)}</button>)}</div>
        </div>
        {urg === 'today' && <p className="vt-note vt-note--box is-warn"><Icon name="siren" size="sm" /><span>{t('vet.o.emergency', { phone: prof.night || prof.phone || '112' })}</span></p>}
        <p className="vt-note"><Icon name="info" size="sm" /> {t('vet.o.free')}</p>
        {err && <p className="vt-err">{err}</p>}
      </div>
      <div className="dash-modal__foot">
        <button type="button" className="btn btn--line btn--sm" data-close>{t('vet.cancel')}</button>
        <button type="button" className="btn btn--primary btn--sm" onClick={send}><Icon name="send" size="sm" /> {t('vet.o.send')}</button>
      </div>
    </Modal>
  );
}

/* ---------- a follow-up the clinic recommended: pick a free time, booked at once (no "what happened", no urgency) ----------
   Days around the recommended date (★), the clinic's real free times (its hours, minus its other visits), an optional
   "how is the pet now" for the vet. Paid at the clinic, the price after the visit. */
export function FollowUpModal({ id }) {
  const d = useDash();
  const f = useFmt();
  const { t } = f;
  const v = useVet();
  const keep = useKeep(id);
  const c = v.cases.find((x) => x.id === keep) || null;
  const [day, setDay] = useState(null);
  const [slot, setSlot] = useState(null);
  const [note, setNote] = useState('');
  useEffect(() => { if (id) { setDay(null); setSlot(null); setNote(''); } }, [id]);
  const rec = c?.final?.next ? new Date(c.final.at + c.final.next * 864e5) : null;
  const recIso = rec ? ymd(rec) : null;
  // the clinic's visits already booked (its saved busy times may be older than the board)
  const taken = useMemo(() => new Set(v.cases.filter((x) => c && x.clinicId === c.clinicId && ['booked', 'now'].includes(x.status) && x.booking?.slot).map((x) => +new Date(x.booking.slot))), [v, c]);
  const days = useMemo(() => {
    if (!c) return [];
    const today = new Date(); today.setHours(0, 0, 0, 0);
    const base = rec && rec > today ? new Date(rec) : new Date(today);
    base.setHours(0, 0, 0, 0);
    const out = [];
    for (let k = -3; k <= 10 && out.length < 7; k++) {
      const x = new Date(base); x.setDate(x.getDate() + k);
      if (x < today) continue;
      const iso = ymd(x);
      out.push({ iso, date: x, times: freeTimes(c.clinicId, iso, 'vet').map((s) => s.start || s).filter((s) => s > new Date() && !taken.has(+s)) });
    }
    return out;
  }, [c?.id, taken]); // eslint-disable-line react-hooks/exhaustive-deps
  if (!c) return null;
  const cur = days.find((x) => x.iso === day) || days.find((x) => x.iso === recIso && x.times.length) || days.find((x) => x.times.length) || days[0];
  const fmtDay = (dt, o) => new Intl.DateTimeFormat(f.locale, o).format(dt);
  const hm = (dt) => `${String(dt.getHours()).padStart(2, '0')}:${String(dt.getMinutes()).padStart(2, '0')}`;
  const when = slot ? `${fmtDay(new Date(slot), { weekday: 'short', day: 'numeric', month: 'short' })}, ${hm(new Date(slot))}` : '';
  const visitDate = c.final?.at ? fmtDay(new Date(c.final.at), { day: 'numeric', month: 'long' }) : '';

  function go() {
    if (!slot) return;
    const s = new Date(slot);
    if (taken.has(+s) || !slotFree(c.clinicId, 'vet', s, new Date(+s + slotLen('vet') * 60e3))) { d.toast(t('vet.fu.gone')); setSlot(null); return; }
    bookFollowUp(c.id, { slot, note });
    d.closeModal();
    d.toast(t('vet.fu.toast', { when }));
  }
  return (
    <Modal open={!!id} onClose={d.closeModal} labelledBy="vtFuT">
      <div className="dash-modal__head">
        <div className="vt-who">
          <img src={c.pet.img} alt="" />
          <div><h2 id="vtFuT">{t('vet.fu.title', { pet: c.pet.name })}</h2><span>{t('vet.fu.sub', { clinic: c.clinic, date: visitDate })}</span></div>
        </div>
        <button type="button" className="icon-btn icon-btn--plain" data-close aria-label={t('dash.close')}><Icon name="x" /></button>
      </div>
      <div className="dash-modal__body vt-stack">
        {c.final?.note && <div><p className="dash-label">{t('vet.o.conclusion')}</p><p className="vt-say">{c.final.note}</p></div>}
        <div>
          <p className="dash-label">{t('vet.fu.day')}</p>
          <div className="vt-fu-days" role="radiogroup" aria-label={t('vet.fu.day')}>
            {days.map((x) => (
              <button key={x.iso} type="button" role="radio" aria-checked={cur?.iso === x.iso} disabled={!x.times.length} className={x.iso === recIso ? 'is-rec' : ''}
                onClick={() => { setDay(x.iso); setSlot(null); }}>
                <small>{fmtDay(x.date, { weekday: 'short' })}</small><b>{x.date.getDate()}</b>
                <i>{x.iso === recIso ? '★' : x.times.length ? '' : '—'}</i>
              </button>
            ))}
          </div>
          {recIso && <p className="muted vt-fu-rec">★ {t('vet.fu.rec', { date: fmtDay(rec, { weekday: 'short', day: 'numeric', month: 'long' }) })}</p>}
        </div>
        <div>
          <p className="dash-label">{cur ? t('vet.fu.free', { date: fmtDay(cur.date, { day: 'numeric', month: 'long' }) }) : ''}</p>
          {cur?.times.length
            ? <div className="vt-row">{cur.times.map((s) => <button key={+s} type="button" className="chip chip--sm" aria-pressed={slot === s.toISOString()} onClick={() => setSlot(s.toISOString())}>{hm(s)}</button>)}</div>
            : <p className="vt-note"><Icon name="calendar-x" size="sm" /> {t('vet.fu.none')}</p>}
        </div>
        <label className="vt-field"><span>{t('vet.fu.how', { pet: c.pet.name })}</span>
          <textarea className="vt-area" rows={2} value={note} onChange={(e) => setNote(e.target.value)} placeholder={t('vet.fu.howPh')} /></label>
        <p className="vt-note"><Icon name="store" size="sm" /> {t('vet.fu.pay')}</p>
      </div>
      <div className="dash-modal__foot">
        <button type="button" className="btn btn--line btn--sm" data-close>{t('vet.cancel')}</button>
        <button type="button" className="btn btn--primary btn--sm" disabled={!slot} onClick={go}><Icon name="calendar-check" size="sm" /> {slot ? t('vet.fu.go', { when }) : t('vet.fu.pick')}</button>
      </div>
    </Modal>
  );
}

/* ---------- a clinic's plan, signed online ---------- */
export function ContractModal({ target }) {
  const d = useDash();
  const f = useFmt();
  const { t } = f;
  const x = useKeep(target);
  const [pet, setPet] = useState(0);
  const [agree, setAgree] = useState(false);
  const [done, setDone] = useState(false);
  useEffect(() => { if (target) { setAgree(false); setDone(false); } }, [target]);
  if (!x) return null;
  const plan = clinicOf(x.clinicId).plans.find((p) => p.id === x.planId);
  if (!plan) return null;
  const name = clinicName(x.clinicId);
  const v = readVet();
  const onPlan = (p) => v.contracts.some((k) => k.ownerId === d.uid && k.clinicId === x.clinicId && k.status === 'active' && k.pet?.name === p.name);
  const card = d.payMethods?.find((c) => c.def) || d.payMethods?.[0];
  const free = d.pets.findIndex((p) => !onPlan(p));
  const chosen = d.pets[pet] && !onPlan(d.pets[pet]) ? pet : free;
  const day = new Date().getDate();

  function sign() {
    signContract({ clinicId: x.clinicId, ownerId: d.uid, pet: petCard(d.pets[chosen]), plan });
    setDone(true);
    d.toast(t('vet.o.signed', { name }));
  }
  return (
    <Modal open={!!target} onClose={d.closeModal} labelledBy="vtCtrT">
      <div className="dash-modal__head">
        <div><h2 id="vtCtrT">{t('vet.o.ctrT', { name })}</h2></div>
        <button type="button" className="icon-btn icon-btn--plain" data-close aria-label={t('dash.close')}><Icon name="x" /></button>
      </div>
      <div className="dash-modal__body vt-stack">
        <div className="vt-ctr">
          <span className="dash-label">{planName(t, plan)}</span>
          <span className="vt-plan__pr">{f.money(plan.price)} <small>{t('vet.p.perMonth')} · {t('vet.o.cancelAny')}</small></span>
          <ul>{plan.items.map((i) => <li key={i}><Icon name="check" size="xs" />{itemName(t, i)}</li>)}
            <li><Icon name="phone" size="xs" />{t('vet.o.callPerk', { name })}</li></ul>
        </div>
        {done ? (
          <div className="vt-signed"><span className="vt-signed__ok"><Icon name="check" /></span><h3>{t('vet.o.signedT')}</h3>
            <p className="muted">{t('vet.o.signedD', { pet: d.pets[chosen]?.name || '', name })}</p></div>
        ) : <>
          <p className="dash-label">{t('vet.o.forWhom')}</p>
          <PetPick pets={d.pets} value={chosen} onChange={(i) => !onPlan(d.pets[i]) && setPet(i)} note={(p) => (onPlan(p) ? t('vet.o.already') : '')} />
          <div className="vt-fee">
            <div><span>{t('vet.o.firstPay')}</span><b>{f.money2(plan.price)}</b></div>
            <div><span>{t('vet.o.nextPay', { day })}</span><b>{f.money2(plan.price)}</b></div>
            <div><span>{t('vet.o.card')}</span><b>{card ? `${card.type} •• ${card.last4}` : '—'}</b></div>
          </div>
          {!card && <p className="vt-err">{t('vet.o.noCard')}</p>}
          <label className="vt-agree"><input type="checkbox" checked={agree} onChange={(e) => setAgree(e.target.checked)} /> <span>{t('vet.o.agree', { name })}</span></label>
        </>}
      </div>
      <div className="dash-modal__foot">
        {done ? <button type="button" className="btn btn--primary btn--sm" data-close>{t('vet.o.ok')}</button> : <>
          {!card && <button type="button" className="btn btn--line btn--sm" onClick={() => { d.closeModal(); d.go('payments'); }}>{t('vet.o.addCard')}</button>}
          <button type="button" className="btn btn--primary btn--sm" disabled={!agree || !card || chosen < 0} onClick={sign}><Icon name="pen-line" size="sm" /> {t('vet.o.sign')}</button>
        </>}
      </div>
    </Modal>
  );
}

/* ---------- partner insurance through the clinic ---------- */
export function InsureModal({ target }) {
  const d = useDash();
  const f = useFmt();
  const { t } = f;
  const x = useKeep(target);
  const [tier, setTier] = useState('comfort');
  const [pet, setPet] = useState(0);
  useEffect(() => {
    if (!target) return;
    setTier('comfort');
    const i = d.pets.findIndex((p) => p.name === target.pet);
    setPet(i < 0 ? 0 : i);
  }, [target]); // eslint-disable-line react-hooks/exhaustive-deps
  if (!x) return null;
  const name = clinicName(x.clinicId);
  const direct = clinicOf(x.clinicId).insurance.direct;
  function buy() {
    buyPolicy({ clinicId: x.clinicId, ownerId: d.uid, pet: petCard(d.pets[pet]), tier });
    d.closeModal();
    d.toast(t('vet.o.insured', { pet: d.pets[pet]?.name || '' }));
  }
  return (
    <Modal open={!!target} onClose={d.closeModal} labelledBy="vtInsT">
      <div className="dash-modal__head">
        <div><h2 id="vtInsT">{t('vet.o.insT')}</h2><p className="muted" style={{ fontSize: '.85rem' }}>{t('vet.o.insVia', { name })}</p></div>
        <button type="button" className="icon-btn icon-btn--plain" data-close aria-label={t('dash.close')}><Icon name="x" /></button>
      </div>
      <div className="dash-modal__body vt-stack">
        {d.pets.length > 1 && <PetPick pets={d.pets} value={pet} onChange={setPet} />}
        <div className="vt-tiers vt-tiers--pick">
          {INS_TIERS.map((x2) => (
            <button key={x2.k} type="button" aria-pressed={tier === x2.k} onClick={() => setTier(x2.k)}>
              <b>{t('vet.i.t.' + x2.k)}</b><strong>{t('vet.i.month', { amount: f.money(x2.price) })}</strong><span>{t('vet.i.d.' + x2.k, { cover: f.money(x2.cover) })}</span>
            </button>
          ))}
        </div>
        {direct && <p className="vt-note"><Icon name="shield-check" size="sm" /> {t('vet.o.direct', { name })}</p>}
      </div>
      <div className="dash-modal__foot">
        <button type="button" className="btn btn--line btn--sm" data-close>{t('vet.cancel')}</button>
        <button type="button" className="btn btn--primary btn--sm" disabled={!d.pets.length} onClick={buy}><Icon name="shield-plus" size="sm" /> {t('vet.o.insGo')}</button>
      </div>
    </Modal>
  );
}
