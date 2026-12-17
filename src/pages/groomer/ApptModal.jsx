/* New / edit appointment: existing or new client, services (price by size), date & time, notes.
   Blocks times outside working hours, closed / weekly-off days and taken times (see Groomer.jsx checkSlot). */
import { useEffect, useMemo, useRef, useState } from 'react';
import AddressPicker from '../../components/AddressPicker.jsx';
import Icon from '../../components/Icon.jsx';
import Modal from '../../components/Modal.jsx';
import { flagError, initialsAvatar, isPhone, ls, phoneInput, ymd } from '../../lib/utils.js';
import { userKey } from '../../lib/users.js';
import { clientIdOf } from '../provider/core.jsx';
import { useDash, useFmt } from '../dashboard/shared.jsx';
import { SPECIES_EMOJI, hhmm, ownerOf } from '../provider/shared.jsx';
import { OWNERS } from '../provider/data.js';
import { GROUPS, SIZES, groupOf } from './data.js';
import { freeSlots, quote } from './shared.jsx';
import { dayHours } from './hours.js';

const WEEKS = 8; // the calendar looks this far ahead
const toMin = (hm) => Number(hm.slice(0, 2)) * 60 + Number(hm.slice(3, 5));

const SPECIES = ['dog', 'cat', 'other']; // the salon grooms dogs and cats (no rabbits)
const EMPTY_NEW = { pet: '', owner: '', phone: '', species: 'dog', kind: '', breed: '', size: 'M', address: null };
/* Same person? Phones compared by their last 8 digits (+358 40… = 040…); names case- and space-insensitive */
const tail8 = (p) => String(p || '').replace(/\D/g, '').slice(-8);
const samePhone = (a, b) => tail8(a).length >= 6 && tail8(a) === tail8(b);
const sameName = (a, b) => String(a || '').trim().toLowerCase().replace(/\s+/g, ' ') === String(b || '').trim().toLowerCase().replace(/\s+/g, ' ') && !!String(a || '').trim();
/* the owner's own photo from the profile: a link, or an uploaded picture if it is small (it is copied into my cards) */
const profilePhoto = (photos) => (photos || []).find((ph) => ph.startsWith('http') || (ph.startsWith('data:') && ph.length < 200e3)) || '';

const sizeOfKg = (kg) => { const w = Number(kg) || 0; return !w ? 'M' : w < 10 ? 'S' : w <= 25 ? 'M' : w <= 40 ? 'L' : 'XL'; };

/* Pets of owners I chat with (owners with an account) who are not my clients yet: 'chat:<conv>:<pet>' → a client-like card.
   Without them a new owner's "Bruno" could only be booked as my demo client "Bruno" — with someone else's name on it. */
function useChatPets(open) {
  const d = useDash();
  return useMemo(() => {
    if (!open) return {};
    const out = {};
    const seen = new Set();
    (d.convs || []).filter((c) => c.ownerId).forEach((c) => {
      const pets = ls.get(userKey(c.ownerId, 'pets'), []) || [];
      pets.filter((x) => ['dog', 'cat'].includes(x.species) && x.name).forEach((x) => {
        const key = c.ownerId + ':' + x.name.toLowerCase();
        if (seen.has(key)) return;
        seen.add(key);
        // already my client (booked before / from an accepted request): that card is used instead
        const isClient = Object.values(d.clients).some((cl) => cl.pet.toLowerCase() === x.name.toLowerCase()
          && (cl.owner === c.id || clientIdOf(cl.owner, d.mk) === c.ownerId));
        if (isClient) return;
        out[`chat:${c.id}:${x.name}`] = {
          pet: x.name, species: x.species, breed: x.breed || '', size: sizeOfKg(x.weight),
          img: profilePhoto(x.photos) || initialsAvatar(x.name, ''),
          owner: c.id, ownerName: c.name, phone: OWNERS[c.id]?.phone || '', fromChat: true, allergies: '', memo: '', history: [],
        };
      });
    });
    return out;
  }, [open, d.convs, d.clients, d.mk]);
}

export default function ApptModal({ state }) {
  const f = useFmt();
  const d = useDash();
  const { t } = f;
  const open = !!state;
  const editing = state?.id != null ? d.appts.find((a) => a.id === state.id) : null;

  const [mode, setMode] = useState('existing');
  const [clientId, setClientId] = useState('');
  const [nc, setNc] = useState(EMPTY_NEW);
  const [linkOwner, setLinkOwner] = useState(null); // new pet for an owner I already have: { owner, name, phone }
  const [services, setServices] = useState([]);
  const [date, setDate] = useState(ymd(new Date()));
  const [time, setTime] = useState('');
  const [month, setMonth] = useState(null); // first day of the month the calendar shows
  const [note, setNote] = useState('');
  const [error, setError] = useState('');
  const [firstOwner, setFirstOwner] = useState(null); // opened from a chat: that owner's pets first in the list
  const petRef = useRef(), clientRef = useRef(), svcRef = useRef(), phoneRef = useRef(), ownerRef = useRef();
  const chatPets = useChatPets(open);
  // archived / deleted cards are not offered (the client of an appointment being edited still is)
  const pool = useMemo(() => ({ ...d.activeClients, ...(editing && d.clients[editing.client] ? { [editing.client]: d.clients[editing.client] } : {}), ...chatPets }), [d.activeClients, d.clients, editing, chatPets]);

  // Fill the form whenever the dialog opens
  useEffect(() => {
    if (!open) return;
    setError('');
    if (editing) {
      setMode('existing'); setClientId(editing.client); setServices([...editing.services]);
      setDate(ymd(editing.start)); setTime(hhmm(editing.start)); setNote(editing.note || '');
    } else {
      const p = state.preset || {};
      const ofOwner = p.owner ? Object.entries(pool).filter(([, c]) => c.owner === p.owner || (c.owner && clientIdOf(c.owner, d.mk) && clientIdOf(c.owner, d.mk) === clientIdOf(p.owner, d.mk))).map(([id]) => id) : [];
      const pick = p.client || (ofOwner.length === 1 ? ofOwner[0] : '');
      setMode(!p.clientOnly && (pick || Object.keys(pool).length) ? 'existing' : 'new');
      setClientId(pick); setFirstOwner(p.owner || null); setNc(EMPTY_NEW); setServices(p.services || []); setLinkOwner(null);
      // «＋ Питомец» on a client card: a new pet for that owner
      const base = p.petFor && d.clients[p.petFor];
      if (base) { const o = { owner: base.owner, name: ownerOf(base.owner).name, phone: base.phone || '' }; setMode('new'); setLinkOwner(o); setNc({ ...EMPTY_NEW, owner: o.name, phone: o.phone }); }
      // no day given: the first day with a free hour (a new visit opens on a day it can actually go to)
      const len = Math.max(15, quote(p.services || [], (pool[pick] || {}).size || 'M', d.prices).min || 60);
      let first = p.date && freeTimes(p.date, len).length ? p.date : '';
      for (let i = 0; i < WEEKS * 7 && !first; i++) { const x = new Date(); x.setDate(x.getDate() + i); if (freeTimes(ymd(x), len).length) first = ymd(x); }
      const day = first || ymd(new Date());
      setDate(day); setTime(p.time && day === p.date && freeTimes(day, len).includes(p.time) ? p.time : ''); setNote('');
    }
    setMonth(null);
  }, [open, state?.id, state?.preset]); // eslint-disable-line react-hooks/exhaustive-deps

  // Typing a new client: is it someone I already have? Same phone or same owner name → that owner (offer to add the pet to them);
  // the same pet of that owner → a duplicate (pick the existing card instead)
  const mine = Object.entries(d.activeClients); // archived cards are not offered, so not matched either
  const ownerHit = mode === 'new' && !linkOwner
    ? mine.find(([, c]) => samePhone(c.phone, nc.phone)) || mine.find(([, c]) => sameName(ownerOf(c.owner).name, nc.owner))
    : null;
  const ownerKey = linkOwner?.owner ?? ownerHit?.[1].owner;
  const ownerPets = ownerKey != null ? mine.filter(([, c]) => c.owner === ownerKey || (linkOwner && samePhone(c.phone, linkOwner.phone))) : [];
  const dup = mode === 'new' && nc.pet.trim() ? ownerPets.find(([, c]) => sameName(c.pet, nc.pet)) : null;
  function linkTo([, c]) {
    const o = { owner: c.owner, name: ownerOf(c.owner).name, phone: c.phone || nc.phone };
    setLinkOwner(o); setNc((x) => ({ ...x, owner: o.name, phone: o.phone })); setError('');
  }
  function pickExisting(id) { setMode('existing'); setClientId(id); setLinkOwner(null); setError(''); }

  const client = mode === 'existing' ? pool[clientId] : null;
  const size = client ? client.size : nc.size;
  const q = quote(services, size, d.prices);
  const start = new Date(`${date}T${time || '00:00'}`);
  const end = new Date(start.getTime() + Math.max(q.min, 15) * 60e3);
  // the time must fit the working hours and be free (no other appointment / offer awaiting an answer)
  const problem = date && time && !Number.isNaN(start.getTime()) ? d.checkSlot(start, end, { apptId: editing?.id }) : null;
  const dayH = date ? dayHours(d.hours, date) : null;
  // services the salon offers (the edited visit keeps a service taken off the list since), in the price list's groups
  const offered = Object.entries(d.prices).filter(([k, v]) => v.on || services.includes(k)).map(([k]) => k);

  /* Free start times of a day (every 15 min) for a visit this long: working hours, closed days, other visits and offers
     waiting for an answer — the same checks as saving. The visit being edited does not block its own time. */
  function freeTimes(iso, len) {
    const others = editing ? d.appts.filter((a) => a.id !== editing.id) : d.appts;
    const out = freeSlots(iso, others, d.blocked, d.hours, 15, len)
      .filter((s) => !d.checkSlot(s, new Date(s.getTime() + len * 60e3), { apptId: editing?.id }))
      .map(hhmm);
    if (editing && ymd(editing.start) === iso && !out.includes(hhmm(editing.start))) out.push(hhmm(editing.start));
    return out.sort((a, b) => toMin(a) - toMin(b));
  }
  const len = Math.max(q.min, 15) || 60;
  const today = new Date(); today.setHours(0, 0, 0, 0);
  const last = new Date(today); last.setDate(last.getDate() + WEEKS * 7);
  const day0 = date ? new Date(date + 'T00:00') : today;
  const m0 = month || new Date(day0.getFullYear(), day0.getMonth(), 1);
  // the shown month: free times of each day (counted once per month / length / bookings)
  const monthFree = useMemo(() => {
    if (!open) return {};
    const out = {};
    const n = new Date(m0.getFullYear(), m0.getMonth() + 1, 0).getDate();
    for (let i = 1; i <= n; i++) {
      const x = new Date(m0.getFullYear(), m0.getMonth(), i);
      if (x < today || x >= last) continue;
      out[ymd(x)] = freeTimes(ymd(x), len);
    }
    if (editing && !(ymd(editing.start) in out)) out[ymd(editing.start)] = freeTimes(ymd(editing.start), len);
    return out;
  }, [open, +m0, len, d.appts, d.blocked, d.hours, editing?.id]); // eslint-disable-line react-hooks/exhaustive-deps
  const times = date ? (monthFree[date] ?? freeTimes(date, len)) : [];
  const lead = (m0.getDay() + 6) % 7; // weeks start on Monday
  const cells = [...Array(lead).fill(null), ...Array.from({ length: new Date(m0.getFullYear(), m0.getMonth() + 1, 0).getDate() }, (_, i) => new Date(m0.getFullYear(), m0.getMonth(), i + 1))];
  const canPrev = m0 > today;
  const canNext = new Date(m0.getFullYear(), m0.getMonth() + 1, 1) < last;
  const weekdays = Array.from({ length: 7 }, (_, i) => new Intl.DateTimeFormat(f.locale, { weekday: 'short' }).format(new Date(2024, 0, 1 + i)));
  const monthName = ((s) => s.charAt(0).toUpperCase() + s.slice(1))(new Intl.DateTimeFormat(f.locale, { month: 'long', year: 'numeric' }).format(m0));

  // «New client» on Clients & pets: the same new-client form, no services / time — only the card is made
  const clientOnly = !editing && !!state?.preset?.clientOnly;

  function onSubmit(e) {
    e.preventDefault();
    if (clientOnly) {
      if (!nc.pet.trim()) { flagError(petRef.current); petRef.current.querySelector('input').focus(); setError(t('val.petName')); return; }
      if (!nc.owner.trim()) { flagError(ownerRef.current); ownerRef.current.querySelector('input').focus(); setError(t('val.ownerName')); return; }
      if (!isPhone(nc.phone)) { flagError(phoneRef.current); phoneRef.current.querySelector('input').focus(); setError(t('val.phone')); return; }
      if (dup) { flagError(petRef.current); setError(t('gr.appt.dup', { pet: dup[1].pet, owner: ownerOf(dup[1].owner).name })); return; }
      const cid = d.addClient({ ...nc, pet: nc.pet.trim(), owner: linkOwner ? linkOwner.owner : nc.owner.trim(), phone: nc.phone.trim() });
      d.setSelClient(cid); d.toast(t('gr.cl.added', { pet: nc.pet.trim() })); d.closeModal();
      return;
    }
    if (mode === 'existing' && !client) { flagError(clientRef.current); setError(t('gr.appt.pick')); return; }
    if (mode === 'new' && !nc.pet.trim()) { flagError(petRef.current); petRef.current.querySelector('input').focus(); setError(t('val.petName')); return; }
    if (mode === 'new' && !nc.owner.trim()) { flagError(ownerRef.current); ownerRef.current.querySelector('input').focus(); setError(t('val.ownerName')); return; }
    if (mode === 'new' && !isPhone(nc.phone)) { flagError(phoneRef.current); phoneRef.current.querySelector('input').focus(); setError(t('val.phone')); return; }
    if (dup) { flagError(petRef.current); setError(t('gr.appt.dup', { pet: dup[1].pet, owner: ownerOf(dup[1].owner).name })); return; }
    if (!services.length) { flagError(svcRef.current); setError(t('gr.appt.needSvc')); return; }
    if (!date || !time) { setError(t('gr.appt.needTime')); return; }
    if (problem) { setError(problem.msg); return; }
    const saved = d.saveAppt({
      id: editing?.id, clientId: mode === 'existing' && !client.fromChat ? clientId : null,
      newClient: mode === 'new' ? { ...nc, pet: nc.pet.trim(), owner: linkOwner ? linkOwner.owner : nc.owner.trim() || nc.pet.trim(), phone: nc.phone.trim() }
        : client.fromChat ? { pet: client.pet, species: client.species, breed: client.breed, size: client.size, owner: client.owner, phone: '', img: client.img } : null,
      services, start, end, price: q.price, note: note.trim(),
    });
    if (saved) d.closeModal();
  }

  return (
    <Modal open={open} onClose={d.closeModal} labelledBy="apptTitle" panelAs="form" panelProps={{ noValidate: true, onSubmit }}>
      <div className="dash-modal__head">
        <h2 id="apptTitle">{t(editing ? 'gr.appt.edit' : clientOnly ? 'gr.cl.new' : 'gr.appt.new')}</h2>
        <button type="button" className="icon-btn icon-btn--plain" data-close aria-label={t('dash.close')}><Icon name="x" /></button>
      </div>
      <div className="dash-modal__body">
        {!editing && !clientOnly && (
          <div className="gr-seg" role="group">
            <button type="button" aria-pressed={mode === 'existing'} onClick={() => setMode('existing')}>{t('gr.appt.existing')}</button>
            <button type="button" aria-pressed={mode === 'new'} onClick={() => { setMode('new'); setError(''); }}>{t('gr.appt.newClient')}</button>
          </div>
        )}

        {mode === 'existing' ? (
          <ClientPicker value={clientId} disabled={!!editing} fieldRef={clientRef} pool={pool} firstOwner={firstOwner}
            onChange={(id) => { setClientId(id); setError(''); }} />
        ) : (
          <>
            {linkOwner && (
              <div className="gr-owner-link is-on">
                <img src={ownerOf(linkOwner.owner).img} alt="" />
                <span><b>{t('gr.appt.addTo', { owner: linkOwner.name })}</b><small>{ownerPets.length ? t('gr.appt.hasPets', { pets: ownerPets.map(([, c]) => c.pet).join(', ') }) : linkOwner.phone}</small></span>
                <button type="button" className="btn btn--ghost btn--xs" onClick={() => { setLinkOwner(null); setNc((x) => ({ ...x, owner: '', phone: '' })); }}>{t('gr.appt.otherOwner')}</button>
              </div>
            )}
            <div className="dash-grid-2">
              <div className="field" ref={petRef}><Icon name="paw-print" /><div className="field__body"><label htmlFor="apPet">{t('gr.appt.pet')} *</label>
                <input id="apPet" autoComplete="off" value={nc.pet} onChange={(e) => { setNc((x) => ({ ...x, pet: e.target.value })); petRef.current.classList.remove('is-error'); }} /></div></div>
              <div className="field"><Icon name="dna" /><div className="field__body"><label htmlFor="apBreed">{t('gr.appt.breed')}</label>
                <input id="apBreed" autoComplete="off" value={nc.breed} onChange={(e) => setNc((x) => ({ ...x, breed: e.target.value }))} /></div></div>
              <div className="field" ref={ownerRef}><Icon name="user" /><div className="field__body"><label htmlFor="apOwner">{t('gr.appt.owner')} *</label>
                <input id="apOwner" autoComplete="off" value={nc.owner} readOnly={!!linkOwner} onChange={(e) => { setNc((x) => ({ ...x, owner: e.target.value })); ownerRef.current.classList.remove('is-error'); setError(''); }} /></div></div>
              <div className="field" ref={phoneRef}><Icon name="phone" /><div className="field__body"><label htmlFor="apPhone">{t('gr.appt.phone')} *</label>
                <input id="apPhone" readOnly={!!linkOwner} type="tel" inputMode="tel" autoComplete="off" placeholder="+358 40 123 4567" value={nc.phone}
                  onChange={(e) => { setNc((x) => ({ ...x, phone: phoneInput(e.target.value) })); phoneRef.current.classList.remove('is-error'); setError(''); }} /></div></div>
            </div>
            {ownerHit && !dup && (
              <div className="gr-owner-link">
                <img src={ownerOf(ownerHit[1].owner).img} alt="" />
                <span><b>{t('gr.appt.known', { owner: ownerOf(ownerHit[1].owner).name })}</b><small>{[ownerHit[1].phone, t('gr.appt.hasPets', { pets: mine.filter(([, c]) => c.owner === ownerHit[1].owner).map(([, c]) => c.pet).join(', ') })].filter(Boolean).join(' · ')}</small></span>
                <button type="button" className="btn btn--soft btn--xs" onClick={() => linkTo(ownerHit)}><Icon name="plus" size="xs" /> {t('gr.appt.addPet')}</button>
              </div>
            )}
            {dup && (
              <div className="gr-owner-link is-dup">
                <img src={dup[1].img} alt="" />
                <span><b>{t('gr.appt.dupT', { pet: dup[1].pet })}</b><small>{[ownerOf(dup[1].owner).name, dup[1].breed].filter(Boolean).join(' · ')}</small></span>
                <button type="button" className="btn btn--soft btn--xs" onClick={() => pickExisting(dup[0])}><Icon name="check" size="xs" /> {t('gr.appt.useIt')}</button>
              </div>
            )}
            <div>
              <p className="dash-label">{t('gr.appt.species')}</p>
              <div className="dash-chips">{SPECIES.map((s) => <button key={s} type="button" className="chip" aria-pressed={nc.species === s} onClick={() => setNc((x) => ({ ...x, species: s }))}>{SPECIES_EMOJI[s]} {t('pet.' + s)}</button>)}</div>
              {nc.species === 'other' && <div className="field kind-field" style={{ marginTop: '.5rem' }}><Icon name="paw-print" /><div className="field__body"><label>{t('pet.kind')}</label><input autoComplete="off" placeholder={t('pet.kindPh')} value={nc.kind} onChange={(e) => setNc((x) => ({ ...x, kind: e.target.value }))} /></div></div>}
            </div>
            <div>
              <p className="dash-label">{t('gr.size')}</p>
              <div className="dash-chips">{SIZES.map((s) => <button key={s} type="button" className="chip" aria-pressed={nc.size === s} onClick={() => setNc((x) => ({ ...x, size: s }))}>{t('gr.size.' + s)}</button>)}</div>
            </div>
            {/* the owner's address, optional; a known owner already has one on their other pets' cards */}
            {!linkOwner && (
              <div className="ap-addr">
                <p className="dash-label">{t('gr.addr.label')} <span className="muted" style={{ textTransform: 'none', letterSpacing: 0 }}>· {t('gr.addr.optional')}</span></p>
                <AddressPicker id="apAddr" value={nc.address || { addr: '', unit: '', zip: '', city: d.account?.profile?.city || '', country: d.account?.profile?.country }}
                  near={d.account?.profile?.geo} country={nc.address?.country || d.account?.profile?.country || undefined} locate={false}
                  onChange={(patch) => setNc((x) => ({ ...x, address: { ...(x.address || { city: d.account?.profile?.city || '', country: d.account?.profile?.country }), ...patch } }))} />
              </div>
            )}
          </>
        )}

        {!clientOnly && (<>
        <div ref={svcRef}>
          <p className="dash-label">{t('gr.appt.services')} <span className="muted" style={{ textTransform: 'none', letterSpacing: 0 }}>· {mode === 'existing' && !client ? t('gr.appt.pricesFor', { size: t('gr.size.' + size) }) : t('gr.size.' + size)}</span></p>
          {/* the price list's sections; each row: tick · name · how long · price for this pet's size */}
          <div className="ap-svc">
            {GROUPS.map((g) => {
              const ks = offered.filter((k) => groupOf(k, d.prices[k]) === g);
              if (!ks.length) return null;
              return (
                <div key={g} className="ap-svc__grp">
                  <p className="ap-svc__h">{t('gr.pr.grp.' + g)}</p>
                  {ks.map((k) => (
                    <button key={k} type="button" className="ap-svc__row" aria-pressed={services.includes(k)}
                      onClick={() => { setServices((s) => (s.includes(k) ? s.filter((x) => x !== k) : [...s, k])); setError(''); }}>
                      <span className="ap-svc__box" aria-hidden="true"><Icon name="check" size="xs" /></span>
                      <span className="ap-svc__name">{d.grSvc(k)}</span>
                      <span className="ap-svc__min">{t('gr.min', { n: d.prices[k].min })}</span>
                      <b className="ap-svc__price">{f.money(d.prices[k].price[size])}</b>
                    </button>
                  ))}
                </div>
              );
            })}
          </div>
        </div>

        {/* When: a month of the salon's calendar (days with a free time are green, the rest greyed out) and the free
            times of the chosen day for as long as the picked services take */}
        <div>
          <p className="dash-label">{t('gr.appt.when')}{services.length > 0 && <span className="muted" style={{ textTransform: 'none', letterSpacing: 0 }}> · {t('gr.min', { n: len })}</span>}</p>
          <div className="ap-when">
            <div className="pt-cal">
              <div className="pt-cal__head">
                <button type="button" className="icon-btn icon-btn--plain icon-btn--sm" disabled={!canPrev} aria-label={t('pt.prev')} onClick={() => setMonth(new Date(m0.getFullYear(), m0.getMonth() - 1, 1))}><Icon name="chevron-left" size="sm" /></button>
                <b>{monthName}</b>
                <button type="button" className="icon-btn icon-btn--plain icon-btn--sm" disabled={!canNext} aria-label={t('pt.next')} onClick={() => setMonth(new Date(m0.getFullYear(), m0.getMonth() + 1, 1))}><Icon name="chevron-right" size="sm" /></button>
              </div>
              <div className="pt-cal__grid">
                {weekdays.map((w) => <span key={w} className="pt-cal__wd">{w}</span>)}
                {cells.map((x, i) => {
                  if (!x) return <span key={'e' + i} />;
                  const iso = ymd(x);
                  const n = monthFree[iso]?.length || 0;
                  return (
                    <button key={iso} type="button" className={`pt-day${iso === date ? ' is-on' : ''}${n ? ' has-free' : ''}`} disabled={!n && iso !== date}
                      aria-pressed={iso === date} onClick={() => { setDate(iso); setTime(''); setError(''); }}>
                      {x.getDate()}
                    </button>
                  );
                })}
              </div>
            </div>
            <div className="ap-when__times">
              <b className="ap-when__day">{date ? f.longDate(date) : ''}</b>
              {dayH && <small className="muted">{dayH.on ? t('gr.hours.thatDay', { from: dayH.from, to: dayH.to }) : t('gr.hours.thatDayOff')}</small>}
              {times.length ? (
                <div className="pt-times">
                  {times.map((s) => (
                    <button key={s} type="button" className={`slot-chip${s === time ? ' is-chosen' : ''}`} aria-pressed={s === time} onClick={() => { setTime(s); setError(''); }}>{s}</button>
                  ))}
                </div>
              ) : dayH?.on && <p className="pro-empty">{t('gr.appt.dayFull')}</p>}
            </div>
          </div>
        </div>

        <div className="field field--top"><Icon name="notebook-pen" /><div className="field__body"><label htmlFor="apNote">{t('gr.appt.notes')}</label>
          <textarea id="apNote" rows="2" value={note} onChange={(e) => setNote(e.target.value)} /></div></div>

        <div className="gr-quote">
          {/* nothing picked yet: say so — "0 min · 10:00–10:15" read like a real (wrong) time */}
          <span><small className="muted" style={{ display: 'block' }}>{t('gr.appt.duration')}</small><b style={{ fontSize: '1rem' }}>{!services.length ? t('gr.appt.pickSvc') : time ? `${t('gr.min', { n: q.min })} · ${f.shortDate(date)}, ${hhmm(start)}–${hhmm(end)}` : `${t('gr.min', { n: q.min })} · ${t('pt.pick')}`}</b></span>
          <span style={{ textAlign: 'right' }}><small className="muted" style={{ display: 'block' }}>{t('gr.appt.total')}</small><b>{services.length ? f.money(q.price) : '—'}</b></span>
        </div>
        </>)}
        {(error || (!clientOnly && problem)) && (
          <div className="dash-policy dash-policy--warn"><Icon name="alert-triangle" size="sm" />
            <span>{error || problem?.msg}</span>
          </div>
        )}
      </div>
      <div className="dash-modal__foot">
        {editing && <button type="button" className="btn btn--ghost-danger btn--sm" style={{ marginRight: 'auto' }} onClick={() => { d.closeModal(); d.cancelAppt(editing); }}>{t('gr.appt.cancel')}</button>}
        <button type="button" className="btn btn--line btn--sm" data-close>{t('dash.cancel')}</button>
        {clientOnly
          ? <button type="submit" className="btn btn--primary btn--sm"><Icon name="user-plus" size="sm" /> {t('gr.cl.addBtn')}</button>
          : <button type="submit" className="btn btn--primary btn--sm" disabled={!!problem}><Icon name="calendar-check" size="sm" /> {t(editing ? 'gr.appt.update' : 'gr.appt.save')}</button>}
      </div>
    </Modal>
  );
}

/* Regular client: type a few letters of the pet, the owner, the breed or the phone — the list narrows as you type
   (a long select had to be scrolled through). ↑ ↓ to move, Enter to pick, Esc to close. */
function ClientPicker({ value, onChange, disabled, fieldRef, pool, firstOwner }) {
  const f = useFmt();
  const { t } = f;
  const inputRef = useRef(null);
  const [searching, setSearching] = useState(false); // a client is chosen: the card shows until «Change» is pressed
  const d = useDash();
  const [q, setQ] = useState('');
  const [open, setOpen] = useState(false);
  const [hi, setHi] = useState(0);
  const boxRef = useRef(null);
  const ownerName = (c) => c.ownerName || ownerOf(c.owner).name;
  const label = (c) => `${c.pet} ${SPECIES_EMOJI[c.species] || ''} · ${ownerName(c)} · ${c.size}`;
  const chosen = pool[value];
  const norm = (x) => String(x || '').toLowerCase();
  const needle = norm(q.trim());
  const mineFirst = ([, c]) => (firstOwner && c.owner === firstOwner ? 0 : 1);
  const all = Object.entries(pool).sort((a, b) => mineFirst(a) - mineFirst(b) || a[1].pet.localeCompare(b[1].pet));
  // the pet's name starting with the letters first, then any other match
  const list = !needle ? all : [
    ...all.filter(([, c]) => norm(c.pet).startsWith(needle)),
    ...all.filter(([, c]) => !norm(c.pet).startsWith(needle) && [c.pet, ownerName(c), c.breed, c.phone].map(norm).join(' ').includes(needle)),
  ];
  useEffect(() => {
    if (!open) return undefined;
    const off = (e) => { if (!boxRef.current?.contains(e.target)) { setOpen(false); setQ(''); } };
    document.addEventListener('mousedown', off);
    return () => document.removeEventListener('mousedown', off);
  }, [open]);
  useEffect(() => { if (!open) setSearching(false); }, [open]);
  const pick = (id) => { onChange(id); setQ(''); setOpen(false); setSearching(false); };
  // one-tap picks under an empty search: the pets seen most recently (last visit), then the rest
  const recent = Object.entries(pool).filter(([, c]) => c.history?.length)
    .sort((a, b) => String(b[1].history[0].date).localeCompare(String(a[1].history[0].date))).slice(0, 6);
  const sizeLine = (c) => [c.breed || (c.species ? t('pet.' + c.species) : ''), c.size && t('gr.size.' + c.size)].filter(Boolean).join(' · ');

  // the chosen client as a card: who it is, how to reach the owner, what to watch out for
  if (chosen && !open && !searching) {
    const phone = chosen.phone || OWNERS[chosen.owner]?.phone || '';
    return (
      <div className="ap-who" ref={fieldRef}>
        <img src={chosen.img} alt="" />
        <div className="ap-who__main">
          <b>{chosen.pet} <span aria-hidden="true">{SPECIES_EMOJI[chosen.species] || ''}</span>{chosen.fromChat && <em className="gr-pick__tag">{t('gr.appt.fromChat')}</em>}</b>
          <small>{sizeLine(chosen)}</small>
          <small><Icon name="user" size="xs" /> {[ownerName(chosen), phone].filter(Boolean).join(' · ')}</small>
          <div className="ap-who__tags">
            {chosen.allergies && <span className="pill pill--red"><Icon name="alert-triangle" size="xs" /> {chosen.allergies}</span>}
            <span className="muted">{chosen.history?.length ? t('gr.cl.last', { date: f.shortDate(chosen.history[0].date) }) : t('gr.cl.never')}</span>
          </div>
        </div>
        {!disabled && (
          <button type="button" className="btn btn--line btn--xs ap-who__change"
            onClick={() => { setSearching(true); setOpen(true); setHi(0); setTimeout(() => inputRef.current?.focus(), 0); }}>
            <Icon name="repeat" size="xs" /> {t('gr.appt.change')}
          </button>
        )}
      </div>
    );
  }
  function onKey(e) {
    if (e.key === 'ArrowDown') { e.preventDefault(); setOpen(true); setHi((i) => Math.min(i + 1, list.length - 1)); }
    else if (e.key === 'ArrowUp') { e.preventDefault(); setHi((i) => Math.max(i - 1, 0)); }
    else if (e.key === 'Enter' && open && list[hi]) { e.preventDefault(); pick(list[hi][0]); }
    else if (e.key === 'Escape' && open) { e.stopPropagation(); setOpen(false); setQ(''); }
  }
  return (
    <div className="gr-pick" ref={boxRef}>
      <div className="field" ref={fieldRef}><Icon name="search" /><div className="field__body">
        <label htmlFor="apClient">{t('gr.appt.pick')}</label>
        <input id="apClient" ref={inputRef} role="combobox" aria-expanded={open} aria-controls="apClientList" aria-autocomplete="list" autoComplete="off" disabled={disabled}
          placeholder={t('gr.appt.searchPh')} value={open || !chosen ? q : label(chosen)}
          onFocus={(e) => { setOpen(true); setHi(0); e.target.select(); }}
          onChange={(e) => { setQ(e.target.value); setOpen(true); setHi(0); }} onKeyDown={onKey} />
      </div>
      {chosen && !open && !disabled && <img className="gr-pick__ava" src={chosen.img} alt="" />}
      </div>
      {open && (
        <ul className="gr-pick__list" id="apClientList" role="listbox">
          {list.slice(0, 8).map(([id, c], i) => (
            <li key={id} role="option" aria-selected={i === hi}>
              <button type="button" onMouseEnter={() => setHi(i)} onMouseDown={(e) => { e.preventDefault(); pick(id); }}>
                <img src={c.img} alt="" />
                <span><b>{c.pet} {SPECIES_EMOJI[c.species] || ''}{c.fromChat && <em className="gr-pick__tag">{t('gr.appt.fromChat')}</em>}</b><small>{[ownerName(c), c.breed, t('gr.size.' + c.size)].filter(Boolean).join(' · ')}</small></span>
                {id === value && <Icon name="check" size="sm" />}
              </button>
            </li>
          ))}
          {!list.length && <li className="gr-pick__none">{t('gr.appt.noMatch')}</li>}
          {list.length > 8 && <li className="gr-pick__none">{t('gr.appt.moreMatches', { n: list.length - 8 })}</li>}
        </ul>
      )}
      {!chosen && !open && recent.length > 0 && (
        <div className="ap-recent">
          <span className="ap-recent__h">{t('gr.appt.recent')}</span>
          {recent.map(([id, c]) => (
            <button key={id} type="button" className="ap-recent__btn" onClick={() => pick(id)}>
              <img src={c.img} alt="" /><span><b>{c.pet}</b><small>{ownerName(c)}</small></span>
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
