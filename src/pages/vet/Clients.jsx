/* Clinic «Клиенты»: everyone who came to the clinic with a request (lib/vet.js cases of this clinic), grouped by owner.
   Left: a searchable list (owner, pet, phone — digits only, «040…» works). Right: the owner's card — phone, visits,
   next visit, what they paid, late cancels / no-shows, their pets (breed, age, vaccination, health) and the history.
   Same layout as the groomer's «Клиенты и питомцы» (.gr-clients / .gr-ch in provider.css). */
import { useEffect, useMemo, useRef, useState } from 'react';
import { useToast } from '../../components/Toast.jsx';
import Modal from '../../components/Modal.jsx';
import { ManualBook } from './Schedule.jsx';
import Icon from '../../components/Icon.jsx';
import { flagError, isPhone, phoneHit, phoneInput, readImages, ymd } from '../../lib/utils.js';
import { readAccount } from '../../lib/account.js';
import { editClient, editPet, lateCount, readVet, useVet } from '../../lib/vet.js';
import { useDash, useFmt } from '../dashboard/shared.jsx';
import { hhmm } from '../provider/shared.jsx';

const tel = (phone) => 'tel:' + String(phone).replace(/[^\d+]/g, '');
/* Clients booked by hand have no PetPals account, so no chat: the clinic writes from its own phone — the SMS app or
   WhatsApp opens with the number (and the text) filled in. A photo can't ride on such a link: it is attached there by hand. */
const smsLink = (phone, text = '') => 'sms:' + String(phone).replace(/[^\d+]/g, '') + (text ? '?body=' + encodeURIComponent(text) : '');
const waLink = (phone, text = '') => 'https://wa.me/' + String(phone).replace(/\D/g, '') + (text ? '?text=' + encodeURIComponent(text) : '');
/* Notes and photos for a pet (per clinic): { 'ownerId|pet': [{ at, text, img, sent }] } — kept with the client's history */
const logKey = (uid) => 'petpals:vetPetLog:' + uid;
const readLog = (uid) => { try { return JSON.parse(localStorage.getItem(logKey(uid))) || {}; } catch { return {}; } };
const whenOf = (c) => (c.booking?.slot ? new Date(c.booking.slot).getTime() : c.createdAt || 0);
/** a visit that already happened (or is happening): closed, at the clinic now, a no-show, or a booked slot already past */
const wasVisit = (c) => c.noShow || c.status === 'closed' || c.status === 'now' || (c.status === 'booked' && whenOf(c) <= Date.now());

/* The clinic's client archive: { ownerId: since (ms) }, per clinic. Only hides the client from the list — every visit,
   bill and chat stays (history settles disputes; there is no deleting). A new request or booking after that brings them back. */
const arcKey = (uid) => 'petpals:vetArchive:' + uid;
const readArc = (uid) => { try { return JSON.parse(localStorage.getItem(arcKey(uid))) || {}; } catch { return {}; } };
const writeArc = (uid, m) => localStorage.setItem(arcKey(uid), JSON.stringify(m));
const archivedAt = (arc, o) => { const at = arc[o.id]; return at && !o.cases.some((c) => (c.createdAt || 0) > at) ? at : null; };
const OPEN = ['new', 'est', 'booked', 'now'];
/* a long history folds: the newest HIST_N + every open one, the rest behind «Показать ещё» */
const HIST_N = 5;
const histCut = (list, all) => (all || list.length <= HIST_N ? list : list.filter((c, i) => i < HIST_N || OPEN.includes(c.status)));
function HistMore({ list, shown, all, setAll }) {
  const { t } = useFmt();
  if (list.length <= HIST_N) return null;
  return <button type="button" className="link-btn vcl-more" onClick={() => setAll(!all)}>{all ? t('vet.cli.histLess') : t('vet.cli.histMore', { n: list.length - shown.length })} <Icon name={all ? 'chevron-up' : 'chevron-down'} size="xs" /></button>;
}

/** the client's address for a bill: from their PetPals profile, else the one typed when the clinic booked them */
function addressOf(o) {
  const p = readAccount(o.id).profile || {};
  const acc = [p.addr, [p.zip, p.city].filter(Boolean).join(' ')].filter(Boolean).join(', ');
  if (p.addr) return { address: acc, fromAccount: true };
  return { address: o.cases.map((c) => c.owner?.address).find(Boolean) || acc || '', fromAccount: false };
}

/* The clinic's own medical record of a pet: { 'ownerId|pet': { vaccines: [{ name, date, next }], health, weight, chip, at } }.
   What the owner wrote in a request (pet.vacc / pet.health) is shown until the clinic fills its own. */
const medKey = (uid) => 'petpals:vetMed:' + uid;
const readMed = (uid) => { try { return JSON.parse(localStorage.getItem(medKey(uid))) || {}; } catch { return {}; } };
function writeMed(uid, key, rec) {
  localStorage.setItem(medKey(uid), JSON.stringify({ ...readMed(uid), [key]: { ...rec, at: Date.now() } }));
  window.dispatchEvent(new Event('petpals:vetmed'));
}

/** This clinic's clients: [{ id, name, img, phone, since, cases (newest first), pets: [{ name, img, breed, age, species, vacc, health }] }] */
export function clinicClients(vet, clinicId) {
  const by = new Map();
  vet.cases.filter((c) => c.clinicId === clinicId && c.ownerId).forEach((c) => {
    const o = by.get(c.ownerId) || { id: c.ownerId, name: c.owner?.name || '—', img: c.owner?.img || '', phone: '', since: Infinity, cases: [], pets: new Map() };
    o.phone = o.phone || c.owner?.phone || '';
    o.since = Math.min(o.since, c.createdAt || Infinity, whenOf(c) || Infinity);
    o.cases.push(c);
    if (c.pet?.name) o.pets.set(c.pet.name, { ...(o.pets.get(c.pet.name) || {}), ...c.pet });
    by.set(c.ownerId, o);
  });
  const med = readMed(clinicId);
  return [...by.values()].map((o) => ({
    ...o,
    phone: o.phone || readAccount(o.id).profile?.phone || '',
    ...addressOf(o),
    cases: o.cases.sort((a, b) => whenOf(b) - whenOf(a)),
    pets: [...o.pets.values()].map((p) => ({ ...p, med: med[o.id + '|' + p.name] || null })),
  })).sort((a, b) => whenOf(b.cases[0]) - whenOf(a.cases[0]));
}

/** a client without a PetPals account (booked by hand): the clinic owns all their details */
const isManual = (o) => String(o.id).startsWith('manual:');
const digits8 = (x) => String(x || '').replace(/\D/g, '').slice(-8);
/* a renamed pet keeps its medical record and notes (both are keyed 'ownerId|pet') */
function movePetKeys(uid, ownerId, from, to) {
  [[medKey(uid), readMed(uid)], [logKey(uid), readLog(uid)]].forEach(([k, m]) => {
    if (!m[ownerId + '|' + from]) return;
    m[ownerId + '|' + to] = m[ownerId + '|' + from]; delete m[ownerId + '|' + from];
    localStorage.setItem(k, JSON.stringify(m));
  });
  window.dispatchEvent(new Event('petpals:vetmed'));
}

/* «Изменить» in the client card: name, phone, address. A PetPals client's name and phone come from their own profile
   (they change them there) — only an address the account does not give is the clinic's. */
function ClientEdit({ o, onClose }) {
  const f = useFmt();
  const d = useDash();
  const { t } = f;
  const manual = isManual(o);
  const [v, setV] = useState({ name: o.name, phone: o.phone || '', address: o.address || '' });
  const [err, setErr] = useState('');
  const nameRef = useRef(), phoneRef = useRef();
  const set = (k) => (e) => { setV((x) => ({ ...x, [k]: k === 'phone' ? phoneInput(e.target.value) : e.target.value })); setErr(''); };
  function save(e) {
    e.preventDefault();
    if (manual && !v.name.trim()) { flagError(nameRef.current); setErr(t('val.ownerName')); return; }
    if (manual && !isPhone(v.phone)) { flagError(phoneRef.current); setErr(t('val.phone')); return; }
    if (manual) {
      const other = clinicClients(readVet(), d.uid).find((x) => x.id !== o.id && x.phone && digits8(x.phone) === digits8(v.phone));
      if (other) { flagError(phoneRef.current); setErr(t('vet.ed.phoneTaken', { name: other.name })); return; }
    }
    editClient(d.uid, o.id, { ...(manual ? { name: v.name, phone: v.phone } : {}), ...(!o.fromAccount ? { address: v.address } : {}) });
    d.toast(t('vet.ed.saved'));
    onClose();
  }
  return (
    <form className="vcl-edit" noValidate onSubmit={save}>
      <p className="dash-label" style={{ margin: 0 }}>{t('vet.ed.title')}</p>
      <div className="dash-grid-2">
        <div className="field" ref={nameRef}><Icon name="user" /><div className="field__body"><label htmlFor="vedName">{t('gr.appt.owner')}{manual ? ' *' : ''}</label>
          <input id="vedName" autoComplete="off" value={v.name} readOnly={!manual} onChange={set('name')} /></div></div>
        <div className="field" ref={phoneRef}><Icon name="phone" /><div className="field__body"><label htmlFor="vedPhone">{t('gr.appt.phone')}{manual ? ' *' : ''}</label>
          <input id="vedPhone" type="tel" inputMode="tel" autoComplete="off" value={v.phone} readOnly={!manual} onChange={set('phone')} /></div></div>
      </div>
      <div className="field"><Icon name="map-pin" /><div className="field__body"><label htmlFor="vedAddr">{t('vet.mb.address')}</label>
        <input id="vedAddr" autoComplete="off" placeholder={t('vet.mb.addressPh')} value={v.address} readOnly={o.fromAccount} onChange={set('address')} /></div></div>
      {!manual && <p className="muted vcl-edit__hint"><Icon name="info" size="xs" /> {t(o.fromAccount ? 'vet.ed.fromAccount' : 'vet.ed.fromAccountName')}</p>}
      {err && <div className="dash-policy dash-policy--warn"><Icon name="alert-triangle" size="sm" /><span>{err}</span></div>}
      <div className="vpn__acts"><span style={{ flex: 1 }} />
        <button type="button" className="btn btn--line btn--sm" onClick={onClose}>{t('dash.cancel')}</button>
        <button type="submit" className="btn btn--primary btn--sm" disabled={!manual && o.fromAccount}><Icon name="check" size="sm" /> {t('vet.ed.save')}</button>
      </div>
    </form>
  );
}

/* «Изменить» in the pet card: name (not for a PetPals client's own pet), species, breed, age */
function PetEdit({ o, p, onSaved, onClose }) {
  const f = useFmt();
  const d = useDash();
  const { t } = f;
  const manual = isManual(o);
  const [v, setV] = useState({ name: p.name, species: p.species || 'dog', breed: p.breed || '', age: p.age ?? '' });
  const [err, setErr] = useState('');
  const nameRef = useRef();
  function save(e) {
    e.preventDefault();
    const name = v.name.trim();
    if (!name) { flagError(nameRef.current); setErr(t('val.petName')); return; }
    if (name.toLowerCase() !== p.name.toLowerCase() && o.pets.some((x) => x.name.toLowerCase() === name.toLowerCase())) { flagError(nameRef.current); setErr(t('vet.ed.petTaken', { name })); return; }
    const age = String(v.age).trim() === '' ? '' : Math.max(0, Math.min(40, Number(String(v.age).replace(',', '.')) || 0));
    editPet(d.uid, o.id, p.name, { ...(manual ? { name } : {}), species: v.species, breed: v.breed.trim(), age });
    if (manual && name !== p.name) movePetKeys(d.uid, o.id, p.name, name);
    d.toast(t('vet.ed.petSaved', { pet: manual ? name : p.name }));
    onSaved(manual ? name : p.name);
  }
  return (
    <form className="vcl-edit" noValidate onSubmit={save}>
      <div className="dash-grid-2">
        <div className="field" ref={nameRef}><Icon name="paw-print" /><div className="field__body"><label htmlFor="vepName">{t('gr.appt.pet')} *</label>
          <input id="vepName" autoComplete="off" value={v.name} readOnly={!manual} onChange={(e) => { setV((x) => ({ ...x, name: e.target.value })); setErr(''); }} /></div></div>
        <div className="field"><Icon name="dna" /><div className="field__body"><label htmlFor="vepBreed">{t('gr.appt.breed')}</label>
          <input id="vepBreed" autoComplete="off" value={v.breed} onChange={(e) => setV((x) => ({ ...x, breed: e.target.value }))} /></div></div>
      </div>
      <div className="vcl-edit__row">
        <div className="dash-chips">
          {['dog', 'cat', 'other'].map((k) => <button key={k} type="button" className="chip" aria-pressed={v.species === k} onClick={() => setV((x) => ({ ...x, species: k }))}>{t('pet.' + k)}</button>)}
        </div>
        <div className="field vcl-edit__age"><Icon name="calendar-days" /><div className="field__body"><label htmlFor="vepAge">{t('vet.ed.age')}</label>
          <input id="vepAge" inputMode="decimal" value={v.age} onChange={(e) => setV((x) => ({ ...x, age: e.target.value.replace(/[^\d.,]/g, '') }))} /></div></div>
      </div>
      {!manual && <p className="muted vcl-edit__hint"><Icon name="info" size="xs" /> {t('vet.ed.petFromAccount')}</p>}
      {err && <div className="dash-policy dash-policy--warn"><Icon name="alert-triangle" size="sm" /><span>{err}</span></div>}
      <div className="vpn__acts"><span style={{ flex: 1 }} />
        <button type="button" className="btn btn--line btn--sm" onClick={onClose}>{t('dash.cancel')}</button>
        <button type="submit" className="btn btn--primary btn--sm"><Icon name="check" size="sm" /> {t('vet.ed.save')}</button>
      </div>
    </form>
  );
}

export default function VetClients() {
  const f = useFmt();
  const d = useDash();
  const { t } = f;
  const vet = useVet();
  const [q, setQ] = useState('');
  const [tab, setTab] = useState('active');
  const [arc, setArc] = useState(() => readArc(d.uid));
  const toast = useToast();
  const [walkIn, setWalkIn] = useState(null); // «Добавить клиента»: someone came to the clinic with their pet
  const [medV, setMedV] = useState(0); // the clinic edited a pet's medical record
  useEffect(() => { const on = () => setMedV((n) => n + 1); window.addEventListener('petpals:vetmed', on); return () => window.removeEventListener('petpals:vetmed', on); }, []);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const everyone = useMemo(() => clinicClients(vet, d.uid), [vet, d.uid, medV]);
  const nArc = everyone.filter((o) => archivedAt(arc, o)).length;
  const all = everyone.filter((o) => !!archivedAt(arc, o) === (tab === 'archive'));
  function archive(o) {
    const open = o.cases.filter((c) => OPEN.includes(c.status));
    if (open.length) { toast(t('vet.arc.blocked', { name: o.name })); return; }
    const m = { ...arc, [o.id]: Date.now() }; writeArc(d.uid, m); setArc(m);
    toast(t('vet.arc.done', { name: o.name }));
  }
  function restore(o) {
    const m = { ...arc }; delete m[o.id]; writeArc(d.uid, m); setArc(m);
    toast(t('arc.restored', { pet: o.name }));
  }
  const norm = (s) => String(s ?? '').toLowerCase();
  const list = all.filter((o) => !q.trim() || [o.name, ...o.pets.map((p) => `${p.name} ${p.breed || ''}`)].map(norm).join(' ').includes(norm(q.trim())) || phoneHit(o.phone, q));
  const selId = list.some((o) => o.id === d.vetClient) ? d.vetClient : list[0]?.id;
  const sel = all.find((o) => o.id === selId);

  return (
    <section className="dash-view">
      <div className="dash-head">
        <div><h1 className="dash-h1">{t('vet.nav.clients')}</h1><p className="dash-lead">{t('vet.cli.lead')}</p></div>
        <div className="pro-head-actions">
          <button type="button" className="btn btn--primary btn--lg" onClick={() => setWalkIn({ walkIn: true })}><Icon name="user-plus" size="sm" /> {t('vet.cli.add')}</button>
        </div>
      </div>
      {walkIn && <ManualBook at={walkIn} onDone={(c) => { setWalkIn(null); if (c) { setTab('active'); setQ(''); d.setVetClient(c.ownerId); } }} />}
      <div className="gr-clients">
        <div className="card card--line pro-panel">
          <div className="field field--pill" style={{ marginBottom: '.75rem' }}><Icon name="search" size="sm" /><div className="field__body">
            <input type="search" placeholder={t('vet.cli.search')} aria-label={t('vet.cli.search')} value={q} onChange={(e) => setQ(e.target.value)} />
          </div></div>
          <div className="gr-seg tr-stu-tabs" role="tablist">
            <button type="button" role="tab" aria-selected={tab === 'active'} aria-pressed={tab === 'active'} onClick={() => setTab('active')}>{t('arc.tabMain')} <span className="muted">{everyone.length - nArc}</span></button>
            <button type="button" role="tab" aria-selected={tab === 'archive'} aria-pressed={tab === 'archive'} onClick={() => setTab('archive')}><Icon name="archive" size="xs" /> {t('arc.tab')} <span className="muted">{nArc}</span></button>
          </div>
          <div className="gr-client-list">
            {list.map((o) => {
              const last = o.cases.find(wasVisit);
              return (
                <button key={o.id} type="button" className="gr-client" aria-current={o.id === selId} onClick={() => d.setVetClient(o.id)}>
                  <img src={o.img} alt="" />
                  <span style={{ minWidth: 0 }}>
                    <b>{o.name}</b>
                    <small>{o.pets.map((p) => p.name).join(', ')}{q && phoneHit(o.phone, q) ? ' · ' + o.phone : ''} · {last ? t('gr.cl.last', { date: f.shortDate(ymd(new Date(whenOf(last)))) }) : t('vet.cli.noVisits')}</small>
                  </span>
                </button>
              );
            })}
            {!list.length && <p className="pro-empty">{tab === 'archive' && !all.length ? t('vet.arc.empty') : all.length ? t('gr.cl.empty') : t('vet.cli.none')}</p>}
          </div>
        </div>
        {sel && <ClientCard key={sel.id} o={sel} archived={archivedAt(arc, sel)} onArchive={() => archive(sel)} onRestore={() => restore(sel)} />}
      </div>
    </section>
  );
}

function ClientCard({ o, archived, onArchive, onRestore }) {
  const f = useFmt();
  const d = useDash();
  const { t } = f;
  const [petOpen, setPetOpen] = useState(null); // a pet's card
  const [booking, setBooking] = useState(null); // «Записать на приём» for this client
  const [histAll, setHistAll] = useState(false);
  const [editing, setEditing] = useState(false);
  const hist = histCut(o.cases, histAll);
  const visits = o.cases.filter(wasVisit);
  const next = o.cases.filter((c) => c.status === 'booked' && whenOf(c) > Date.now()).sort((a, b) => whenOf(a) - whenOf(b))[0];
  const paid = o.cases.reduce((s, c) => s + (c.status === 'closed' ? Number(c.final?.total) || 0 : 0), 0);
  const late = lateCount(o.id);
  const stLabel = (c) => (c.noShow ? t('vet.cli.noShow') : ['new', 'est', 'booked', 'now', 'closed'].includes(c.status) ? t('vet.col.' + c.status) : t('vet.cli.cancelled'));
  const stKey = (c) => (c.noShow || !['new', 'est', 'booked', 'now', 'closed'].includes(c.status) ? 'off' : c.status);
  const dt = (c) => { const x = new Date(whenOf(c)); return c.booking?.slot ? `${f.shortDate(ymd(x))}, ${hhmm(x)}` : f.shortDate(ymd(x)); };

  return (
    <div className="card card--line pro-panel" style={{ display: 'flex', flexDirection: 'column', gap: '1.25rem', minWidth: 0 }}>
      <div className="gr-ch">
        <div className="gr-ch__top">
          <img className="gr-ch__photo" src={o.img} alt="" />
          <div className="gr-ch__who">
            <h2>{o.name}</h2>
            <p>{t('vet.cli.since', { date: f.shortDate(ymd(new Date(o.since))) })}</p>
            {late > 0 && <div className="gr-ch__tags"><span className="pill pill--red"><Icon name="alert-triangle" size="xs" /> {t('vet.nc.history', { n: late })}</span></div>}
          </div>
          {!editing && <button type="button" className="btn btn--soft btn--sm vcl-edit-btn" onClick={() => setEditing(true)}><Icon name="pencil" size="sm" /> {t('vet.ed.edit')}</button>}
        </div>

        {editing && <ClientEdit o={o} onClose={() => setEditing(false)} />}
        {!editing && <div className="gr-ch__facts">
          <div>
            <small>{t('gr.appt.phone')}</small>
            {o.phone ? <a href={tel(o.phone)}><b>{o.phone}</b></a> : <b className="is-muted">{t('gr.cl.noPhone')}</b>}
          </div>
          <div>
            <small>{t('gr.cl.visitsH')}</small>
            <b>{visits.length}</b>
            <em>{visits[0] ? t('gr.cl.lastShort', { date: f.shortDate(ymd(new Date(whenOf(visits[0])))) }) : t('gr.cl.none')}</em>
          </div>
          <div>
            <small>{t('gr.cl.nextH')}</small>
            {next ? <button type="button" className="gr-ch__next" onClick={() => d.openVetCase(next.id)}><b>{dt(next)}</b><em>{next.pet?.name}</em></button> : <b className="is-muted">—</b>}
          </div>
          <div>
            <small>{t('vet.cli.paid')}</small>
            <b>{f.money(paid)}</b>
          </div>
          <div className="vcl-addr">
            <small>{t('vet.cli.address')}</small>
            {o.address ? <b>{o.address}</b> : <b className="is-muted">{t('vet.cli.noAddress')}</b>}
          </div>
        </div>}

        <div className="vcl-contact">
          {o.phone && (
            <a className="vcl-contact__btn vcl-contact__btn--call" href={tel(o.phone)}>
              <span className="vcl-contact__ic"><Icon name="phone" size="sm" /></span>
              <span><b>{t('gr.act.call')}</b><small>{o.phone}</small></span>
            </a>
          )}
          {!d.isOffline(o.id) && (
            <button type="button" className="vcl-contact__btn vcl-contact__btn--msg" onClick={() => d.messageOwner(o.id)}>
              <span className="vcl-contact__ic"><Icon name="message-circle" size="sm" /></span>
              <span><b>{t('vet.chat.owner')}</b><small>{t('vet.cli.inChat')}</small></span>
            </button>
          )}
          {d.isOffline(o.id) && o.phone && (
            <>
              <a className="vcl-contact__btn vcl-contact__btn--msg" href={smsLink(o.phone)}>
                <span className="vcl-contact__ic"><Icon name="message-square-text" size="sm" /></span>
                <span><b>{t('vet.cli.sms')}</b><small>{t('vet.cli.fromPhone')}</small></span>
              </a>
              <a className="vcl-contact__btn vcl-contact__btn--wa" href={waLink(o.phone)} target="_blank" rel="noreferrer">
                <span className="vcl-contact__ic"><Icon name="send" size="sm" /></span>
                <span><b>WhatsApp</b><small>{t('vet.cli.fromPhone')}</small></span>
              </a>
            </>
          )}
          {!archived && (
            <button type="button" className="vcl-contact__btn vcl-contact__btn--book" onClick={() => setBooking({ client: o })}>
              <span className="vcl-contact__ic"><Icon name="calendar-plus" size="sm" /></span>
              <span><b>{t('vet.cli.book')}</b><small>{t('vet.cli.bookHint')}</small></span>
            </button>
          )}
        </div>
        <div className="vcl-arc">
          {archived
            ? <><span className="muted"><Icon name="archive" size="xs" /> {t('arc.banner', { date: f.shortDate(ymd(new Date(archived))) })}</span><button type="button" className="btn btn--line btn--sm" onClick={onRestore}><Icon name="rotate-ccw" size="sm" /> {t('arc.restore')}</button></>
            : <button type="button" className="btn btn--ghost-danger btn--sm" onClick={onArchive}><Icon name="archive" size="sm" /> {t('arc.move')}</button>}
        </div>
      </div>

      <div>
        <p className="dash-label">{t('vet.cli.pets', { n: o.pets.length })}</p>
        <div className="vcl-pets">
          {o.pets.map((p) => (
            <button key={p.name} type="button" className="vcl-pet" onClick={() => setPetOpen(p.name)} title={t('vet.cli.petOpen')}>
              {p.img ? <img src={p.img} alt="" /> : <span className="vcl-pet__ph"><Icon name="paw-print" /></span>}
              <div>
                <b>{p.name}</b>
                <small>{[p.breed, p.age && t('dash.years', { n: Number(p.age) })].filter(Boolean).join(' · ') || '—'}</small>
                {(p.med?.health || p.health) && <em className="vcl-pet__flag"><Icon name="alert-circle" size="xs" /> {t('vet.cli.hasNotes')}</em>}
              </div>
              <Icon name="chevron-right" size="sm" />
            </button>
          ))}
        </div>
      </div>

      <PetCard o={o} name={petOpen} onRenamed={setPetOpen} onClose={() => setPetOpen(null)} onBook={(p) => { setPetOpen(null); setBooking({ client: o, pet: p }); }} />
      {booking && <ManualBook at={booking} onDone={(c) => { setBooking(null); if (c) d.go('calendar'); }} />}
      <div>
        <p className="dash-label">{t('vet.cli.history')} <span className="muted">· {o.cases.length}</span></p>
        <ul className="vcl-hist">
          {hist.map((c) => (
            <li key={c.id}>
              <span className="vcl-hist__when">{dt(c)}</span>
              <span className="vcl-hist__what">
                <b>{c.pet?.name}</b> <span className={`vcl-st vcl-st--${stKey(c)}`}>{stLabel(c)}</span>
                <small>{c.final?.note || c.text || ''}</small>
              </span>
              <span className="vcl-hist__sum">{c.status === 'closed' && c.final ? f.money(c.final.total) : ''}</span>
              {['new', 'est', 'booked', 'now'].includes(c.status) || (c.status === 'closed' && Date.now() - (c.final?.at || 0) < 7 * 864e5)
                ? <button type="button" className="icon-btn icon-btn--plain" title={t('vet.cal.open')} aria-label={t('vet.cal.open')} onClick={() => d.openVetCase(c.id)}><Icon name="chevron-right" size="sm" /></button>
                : <span />}
            </li>
          ))}
        </ul>
        <HistMore list={o.cases} shown={hist} all={histAll} setAll={setHistAll} />
      </div>
    </div>
  );
}

/* A pet's card: who it is, its health as the clinic knows it, and every request / visit with this clinic (the doctor's
   conclusion and the bill lines of each closed visit) — plus «Записать на приём» for it */
function PetCard({ o, name, onClose, onBook, onRenamed }) {
  const f = useFmt();
  const d = useDash();
  const { t } = f;
  const p = name ? o.pets.find((x) => x.name === name) : null;
  const list = p ? o.cases.filter((c) => c.pet?.name === p.name) : [];
  const [histAll, setHistAll] = useState(false);
  const [editing, setEditing] = useState(false);
  useEffect(() => { setHistAll(false); setEditing(false); }, [name]);
  const shown = histCut(list, histAll);
  const dt = (c) => { const x = new Date(whenOf(c)); return c.booking?.slot ? `${f.shortDate(ymd(x))}, ${hhmm(x)}` : f.shortDate(ymd(x)); };
  return (
    <Modal open={!!p} onClose={onClose} labelledBy="vpcTitle">
      {p && (
        <>
          <div className="dash-modal__head">
            <h2 id="vpcTitle">{t('vet.cli.petCard')}</h2>
            <button type="button" className="icon-btn icon-btn--plain" data-close aria-label={t('dash.close')}><Icon name="x" /></button>
          </div>
          <div className="dash-modal__body vpc">
            <div className="vpc__top">
              {p.img ? <img src={p.img} alt="" /> : <span className="vcl-pet__ph"><Icon name="paw-print" /></span>}
              <div>
                <h3>{p.name}</h3>
                <p className="muted">{[p.breed, p.age && t('dash.years', { n: Number(p.age) })].filter(Boolean).join(' · ') || '—'}</p>
                <p className="muted"><Icon name="user" size="xs" /> {o.name}{o.phone ? ' · ' + o.phone : ''}</p>
              </div>
              {!editing && <button type="button" className="btn btn--soft btn--sm vcl-edit-btn" onClick={() => setEditing(true)}><Icon name="pencil" size="sm" /> {t('vet.ed.edit')}</button>}
            </div>
            {editing && <PetEdit key={p.name} o={o} p={p} onClose={() => setEditing(false)} onSaved={(n) => { setEditing(false); if (n !== p.name) onRenamed(n); }} />}
            <MedCard key={o.id + p.name} o={o} p={p} />
            <p className="dash-label" style={{ margin: 0 }}>{t('vet.cli.history')}{list.length > 0 && <span className="muted"> · {list.length}</span>}</p>
            <PetNotes o={o} p={p} />
            <ul className="vpc__hist">
              {shown.map((c) => (
                <li key={c.id}>
                  <div className="vpc__h"><b>{dt(c)}</b><span className={`vcl-st vcl-st--${['new', 'est', 'booked', 'now', 'closed'].includes(c.status) && !c.noShow ? c.status : 'off'}`}>{c.noShow ? t('vet.cli.noShow') : ['new', 'est', 'booked', 'now', 'closed'].includes(c.status) ? t('vet.col.' + c.status) : t('vet.cli.cancelled')}</span>
                    {c.final && <b className="vpc__sum">{f.money(c.final.total)}</b>}</div>
                  {c.text && <p><small className="muted">{t('vet.cli.reason')}</small> {c.text}</p>}
                  {c.final?.note && <p><small className="muted">{t('vet.cli.conclusion')}</small> {c.final.note}</p>}
                  {c.final?.lines?.length > 0 && <p className="muted vpc__lines">{c.final.lines.map((l) => `${l.name} ${f.money(l.price)}`).join(' · ')}</p>}
                </li>
              ))}
              {!list.length && <li className="muted">{t('gr.cl.none')}</li>}
            </ul>
            <HistMore list={list} shown={shown} all={histAll} setAll={setHistAll} />
          </div>
          <div className="dash-modal__foot">
            <button type="button" className="btn btn--line btn--sm" data-close>{t('dash.close')}</button>
            <button type="button" className="btn btn--primary btn--sm" onClick={() => onBook(p)}><Icon name="calendar-plus" size="sm" /> {t('vet.cli.book')}</button>
          </div>
        </>
      )}
    </Modal>
  );
}

/* «Заметки и фото для владельца» in the pet card: the clinic writes a note (care after the visit, a result) and may add a
   photo. A client with a PetPals account gets it in the chat; a client booked by hand gets the text by SMS / WhatsApp
   from the clinic's phone (the photo is attached there by hand). Everything stays here, with the pet. */
function PetNotes({ o, p }) {
  const f = useFmt();
  const d = useDash();
  const { t } = f;
  const toast = useToast();
  const key = o.id + '|' + p.name;
  const [log, setLog] = useState(() => readLog(d.uid)[key] || []);
  const [text, setText] = useState('');
  const [img, setImg] = useState('');
  const offline = d.isOffline(o.id);
  function save(send) {
    const note = { at: Date.now(), text: text.trim(), img, sent: send && !offline };
    if (!note.text && !note.img) return;
    if (note.sent) d.postToOwner(o.id, null, note.text || t('vet.cli.photoFor', { pet: p.name }), note.img || undefined);
    const all = readLog(d.uid); const next = [note, ...(all[key] || [])];
    localStorage.setItem(logKey(d.uid), JSON.stringify({ ...all, [key]: next }));
    setLog(next); setText(''); setImg('');
    toast(note.sent ? t('vet.cli.noteSent', { name: o.name }) : t('vet.cli.noteSaved'));
  }
  const body = (n) => `${p.name}: ${n.text}`;
  return (
    <div className="vpn">
      <p className="dash-label" style={{ margin: 0 }}>{t('vet.cli.notesH')}</p>
      <div className="vpn__new">
        <textarea id="vpnText" rows={2} placeholder={t('vet.cli.notePh', { pet: p.name })} value={text} onChange={(e) => setText(e.target.value)} />
        {img && <span className="vpn__img"><img src={img} alt="" /><button type="button" className="icon-btn icon-btn--plain" aria-label={t('dash.remove')} onClick={() => setImg('')}><Icon name="x" size="xs" /></button></span>}
        <div className="vpn__acts">
          <label className="btn btn--line btn--sm"><Icon name="camera" size="sm" /> {t('vet.cli.addPhoto')}
            <input type="file" accept="image/*" hidden onChange={(e) => { readImages(e.target.files, 1, 1000).then((u) => u[0] && setImg(u[0])); e.target.value = ''; }} /></label>
          <span style={{ flex: 1 }} />
          <button type="button" className="btn btn--line btn--sm" disabled={!text.trim() && !img} onClick={() => save(false)}>{t('vet.cli.noteSave')}</button>
          {!offline && <button type="button" className="btn btn--primary btn--sm" disabled={!text.trim() && !img} onClick={() => save(true)}><Icon name="send" size="sm" /> {t('vet.cli.noteSend')}</button>}
        </div>
        {offline && <p className="muted vpn__hint">{t('vet.cli.offlineHint')}</p>}
      </div>
      {log.length > 0 && (
        <ul className="vpn__list">
          {log.map((n) => (
            <li key={n.at}>
              {n.img && <a href={n.img} target="_blank" rel="noreferrer"><img src={n.img} alt="" /></a>}
              <div>
                <small className="muted">{f.shortDate(ymd(new Date(n.at)))}, {hhmm(new Date(n.at))}{n.sent ? ' · ' + t('vet.cli.inChatSent') : ''}</small>
                {n.text && <p>{n.text}</p>}
                {offline && o.phone && n.text && (
                  <span className="vpn__send">
                    <a href={smsLink(o.phone, body(n))}><Icon name="message-square-text" size="xs" /> SMS</a>
                    <a href={waLink(o.phone, body(n))} target="_blank" rel="noreferrer"><Icon name="send" size="xs" /> WhatsApp</a>
                  </span>
                )}
              </div>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

/* «Медкарта»: vaccinations (name, date, next due), health notes, weight, microchip — the clinic keeps them up to date.
   Until it does, what the owner wrote is shown (marked «со слов владельца»). */
function MedCard({ o, p }) {
  const f = useFmt();
  const d = useDash();
  const { t } = f;
  const toast = useToast();
  const own = p.med;
  const [edit, setEdit] = useState(false);
  const [v, setV] = useState(null);
  const view = own || { vaccines: p.vacc ? [{ name: '', date: String(p.vacc).slice(0, 10), next: '' }] : [], health: p.health || '', weight: '', chip: '' };
  function open() { setV({ ...view, vaccines: view.vaccines.length ? view.vaccines.map((x) => ({ ...x })) : [{ name: '', date: '', next: '' }] }); setEdit(true); }
  const setVac = (i, k) => (e) => setV((x) => ({ ...x, vaccines: x.vaccines.map((y, j) => (j === i ? { ...y, [k]: e.target.value } : y)) }));
  function save() {
    const vaccines = v.vaccines.filter((x) => x.name.trim() || x.date).map((x) => ({ name: x.name.trim(), date: x.date, next: x.next }));
    writeMed(d.uid, o.id + '|' + p.name, { vaccines, health: v.health.trim(), weight: String(v.weight).trim(), chip: v.chip.trim() });
    setEdit(false); toast(t('vet.med.saved', { pet: p.name }));
  }
  const today = ymd(new Date());
  if (edit) return (
    <div className="vmed vmed--edit">
      <p className="dash-label" style={{ margin: 0 }}>{t('vet.med.title')}</p>
      <div className="vmed__vacs">
        {v.vaccines.map((x, i) => (
          <div key={i} className="vmed__vac">
            <input id={i ? undefined : 'vmedVac'} placeholder={t('vet.med.vacName')} aria-label={t('vet.med.vacName')} value={x.name} onChange={setVac(i, 'name')} />
            <label><small>{t('vet.med.vacDate')}</small><input type="date" max={today} value={x.date} onChange={setVac(i, 'date')} /></label>
            <label><small>{t('vet.med.vacNext')}</small><input type="date" value={x.next} onChange={setVac(i, 'next')} /></label>
            <button type="button" className="icon-btn icon-btn--plain" aria-label={t('dash.remove')} onClick={() => setV((y) => ({ ...y, vaccines: y.vaccines.filter((_, j) => j !== i) }))}><Icon name="x" size="sm" /></button>
          </div>
        ))}
        <button type="button" className="btn btn--line btn--sm" style={{ justifySelf: 'start' }} onClick={() => setV((y) => ({ ...y, vaccines: [...y.vaccines, { name: '', date: today, next: '' }] }))}><Icon name="plus" size="sm" /> {t('vet.med.addVac')}</button>
      </div>
      <label className="vmed__f"><small>{t('vet.cli.health')}</small><textarea id="vmedHealth" rows={3} placeholder={t('vet.med.healthPh')} value={v.health} onChange={(e) => setV((y) => ({ ...y, health: e.target.value }))} /></label>
      <div className="vmed__row">
        <label className="vmed__f"><small>{t('vet.med.weight')}</small><input inputMode="decimal" placeholder="12.5" value={v.weight} onChange={(e) => setV((y) => ({ ...y, weight: e.target.value.replace(/[^\d.,]/g, '') }))} /></label>
        <label className="vmed__f"><small>{t('vet.med.chip')}</small><input placeholder="246…" value={v.chip} onChange={(e) => setV((y) => ({ ...y, chip: e.target.value }))} /></label>
      </div>
      <div className="vpn__acts"><span style={{ flex: 1 }} />
        <button type="button" className="btn btn--line btn--sm" onClick={() => setEdit(false)}>{t('dash.cancel')}</button>
        <button type="button" className="btn btn--primary btn--sm" onClick={save}><Icon name="check" size="sm" /> {t('vet.med.save')}</button>
      </div>
    </div>
  );
  return (
    <div className="vmed">
      <div className="vmed__head">
        <p className="dash-label" style={{ margin: 0 }}>{t('vet.med.title')}{!own && (view.vaccines.length || view.health) ? <span className="muted"> · {t('vet.med.fromOwner')}</span> : null}</p>
        <button type="button" className="btn btn--soft btn--sm" onClick={open}><Icon name="pencil" size="sm" /> {own ? t('vet.med.edit') : t('vet.med.fill')}</button>
      </div>
      <dl className="vpc__kv">
        <div><dt>{t('vet.med.vaccines')}</dt><dd>{view.vaccines.length ? view.vaccines.map((x, i) => (
          <span key={i} className="vmed__v">{x.name || t('vet.cli.vacc')} · {x.date ? f.shortDate(x.date) : '—'}
            {x.next && <em className={x.next < today ? 'is-late' : ''}> → {t('vet.med.nextOn', { date: f.shortDate(x.next) })}</em>}</span>
        )) : '—'}</dd></div>
        <div><dt>{t('vet.cli.health')}</dt><dd>{view.health || '—'}</dd></div>
        {view.weight && <div><dt>{t('vet.med.weight')}</dt><dd>{view.weight}</dd></div>}
        {view.chip && <div><dt>{t('vet.med.chip')}</dt><dd>{view.chip}</dd></div>}
      </dl>
    </div>
  );
}
