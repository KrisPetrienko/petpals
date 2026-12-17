/* Sitter cabinet: who the client is and what the job needs.
   - ClientModal: the owner I talk to / work for (Messages → "Profile", a booking → "Owner") — photo, name, town, on
     PetPals since, their pets with the full pet profile (feeding, health, temper), my bookings with them, call / write.
     The phone only once they booked me.
   - VisitModal: one booking (Today, Calendar → the job) — when and where, door code, medication, the owner's notes for
     this job, their checklist (ticked here = the owner sees it), and the pet's profile: how to feed it, health, temper.
   Data: the owner's account (pets: userKey(id, 'pets')), the marketplace (offer → request notes / checklist), the
   cabinet's demo history for demo clients without an account. */
import { useRef, useState } from 'react';
import Icon from '../../components/Icon.jsx';
import Modal from '../../components/Modal.jsx';
import { readAccount } from '../../lib/account.js';
import { checklistOf, market } from '../../lib/market.js';
import { ownerRating, reviewsOfOwner } from '../../lib/reviews.js';
import { userById, userKey } from '../../lib/users.js';
import { ls, num, ymd, speciesName } from '../../lib/utils.js';
import { starterChecklist } from '../dashboard/ChecklistEditor.jsx';
import { useDash, useFmt } from '../dashboard/shared.jsx';
import { clientIdOf } from './core.jsx';
import { SPECIES_EMOJI, hhmm, mapsUrl, ownerOf } from './shared.jsx';
import { OrderLine } from './views/Today.jsx';

const telHref = (phone) => 'tel:' + String(phone).replace(/[^\d+]/g, '');
const ownerRequest = (reqId) => {
  if (reqId == null) return null;
  const v = ls.get('petpals:ownerRequests', {});
  return (Array.isArray(v) ? v : Object.values(v || {}).flat()).find((r) => r.id === reqId) || null;
};
const petAge = (t, birth) => {
  if (!birth) return null;
  const m = Math.max(0, Math.floor((Date.now() - new Date(birth + 'T12:00')) / (30.44 * 864e5)));
  return m < 12 ? t('own.months', { n: m || 1 }) : t('own.years', { n: Math.floor(m / 12) });
};
const photoOf = (p, fallback) => (p?.photos || []).find(Boolean) || fallback || '';

/** Everything known about a client: account (if any), their pets (profiles), my bookings / guests with them */
function useClient(key) {
  const d = useDash();
  if (!key) return null;
  const uid = clientIdOf(key, d.mk);
  const acc = uid ? readAccount(uid) : null;
  const prof = acc?.profile || {};
  const mine = (owner) => owner === key || (uid && clientIdOf(owner, d.mk) === uid);
  const bookings = (d.bookings || []).filter((b) => mine(b.owner)).sort((a, b) => a.start - b.start);
  const guests = (d.guests || []).filter((g) => mine(g.owner));
  // salon / trainer: my client cards of this owner (pets, phone) — the sitter has bookings and guests instead
  const cards = Object.values(d.clients || d.students || {}).filter((x) => !x.deletedAt && mine(x.owner));
  const known = [...cards.map((x) => ({ name: x.pet, species: x.species || 'dog', breed: x.breed, img: x.img })), ...bookings.map((b) => ({ name: b.pet, species: b.species, img: b.petImg })), ...guests.map((g) => ({ name: g.pet, species: g.species, breed: g.breed, img: g.img }))];
  const saved = uid ? ls.get(userKey(uid, 'pets'), []) || [] : [];
  // their pet profiles; pets I only know from jobs (demo clients without an account) as a short card
  const pets = [
    ...saved.map((p) => ({ ...p, img: photoOf(p, known.find((k) => k.name === p.name)?.img), full: true })),
    ...known.filter((k, i) => !saved.some((p) => p.name === k.name) && known.findIndex((x) => x.name === k.name) === i),
  ];
  const o = ownerOf(key);
  const name = prof.first ? `${prof.first} ${prof.last ? prof.last.charAt(0) + '.' : ''}`.trim() : o.name;
  const booked = bookings.length > 0 || guests.length > 0 || cards.length > 0;
  return {
    key, uid, name, img: acc?.avatar || o.img, city: prof.city || '',
    since: uid ? userById(uid)?.createdAt : null,
    phone: booked ? o.phone || cards.find((x) => x.phone)?.phone || prof.phone || '' : '', // shared once they booked me
    pets, bookings, guests,
    rated: ownerRating(d.mk, uid), reviews: reviewsOfOwner(d.mk, uid), // providers' reviews of this owner
  };
}

/* A pet's profile for the sitter: the four facts, feeding, health (incl. medication), temper */
export function PetSections({ pet, feedFirst = false }) {
  const { t, locale } = useFmt();
  if (!pet?.full) return <p className="prof__empty"><Icon name="paw-print" size="sm" /> {t('cab.pet.none')}</p>;
  const health = pet.healthTags || [];
  const feed = [...(pet.feedTags || []).map((k) => t('dash.feed.' + k)), ...(pet.feedTags?.length && pet.feedTimes ? [t('dash.feed.times', { n: pet.feedTimes })] : [])];
  const longDate = (iso) => new Intl.DateTimeFormat(locale, { day: 'numeric', month: 'long', year: 'numeric' }).format(new Date(iso + 'T12:00'));
  const feeding = (feed.length > 0 || pet.care) && (
    <section key="feed">
      <h3 className="prof__h"><Icon name="utensils" size="xs" /> {t('dash.feeding')}</h3>
      {feed.length > 0 && <div className="prof__chips">{feed.map((s) => <span key={s} className="prof__chip">{s}</span>)}</div>}
      {pet.care && <p className="pet-prof__note">{pet.care}</p>}
    </section>
  );
  const healthBox = (health.length > 0 || pet.health || pet.vacc) && (
    <section key="health">
      <h3 className="prof__h"><Icon name="heart-pulse" size="xs" /> {t('dash.health')}</h3>
      {health.length > 0 && <div className="prof__chips">{health.map((k) => <span key={k} className={`prof__chip${k === 'healthy' ? '' : ' prof__chip--warn'}`}>{t('dash.health.' + k)}</span>)}</div>}
      {pet.health && <p className="pet-prof__note">{pet.health}</p>}
      {pet.vacc && <p className="pet-prof__line"><Icon name="syringe" size="xs" /> {t('dash.lastVacc')}: <b>{longDate(pet.vacc)}</b></p>}
    </section>
  );
  const facts = [
    ['cake', 'dash.age', petAge(t, pet.birth) || '—'],
    ['weight', 'dash.weight', pet.weight != null && pet.weight !== '' ? t('dash.kg', { n: num(locale, pet.weight) }) : '—'],
    ['heart', 'dash.sex', pet.sex ? t('dash.' + pet.sex) : '—'],
    ['shield-check', 'dash.neutered', pet.neut ? t('dash.' + pet.neut) : '—'],
  ];
  return (
    <>
      <div className="prof__facts prof__facts--4 cab-facts">{facts.map(([ic, key, v]) => <div key={key}><Icon name={ic} size="sm" /><b>{v}</b><span>{t(key)}</span></div>)}</div>
      {feedFirst ? [feeding, healthBox] : [healthBox, feeding]}
      {pet.traits?.length > 0 && (
        <section>
          <h3 className="prof__h">{t('pet.traits')}</h3>
          <div className="prof__chips">{pet.traits.map((k) => <span key={k} className="prof__chip">{t('dash.trait.' + k)}</span>)}</div>
        </section>
      )}
    </>
  );
}

/* ---------- The client ---------- */
export function ClientModal({ target, onClose }) {
  const f = useFmt();
  const d = useDash();
  const { t, locale } = f;
  const last = useRef(null);
  if (target) last.current = target; // keep showing it while the dialog animates closed
  const c = useClient(last.current);
  const [petName, setPetName] = useState(null);
  const pet = c?.pets.find((p) => p.name === petName) || null;
  const close = () => { setPetName(null); onClose(); };
  // a full date reads right in every language ("с 1 декабря 2026 г.", not "с декабрь")
  const since = c?.since ? new Intl.DateTimeFormat(locale, { day: 'numeric', month: 'long', year: 'numeric' }).format(new Date(c.since)) : null;
  const upcoming = c ? c.bookings.filter((b) => b.status !== 'done') : [];

  return (
    <Modal open={!!target} onClose={close} base="pp-modal" labelledBy="clientTitle" panelClass="prof">
      {c && (
        <>
          <div className="prof__cover prof__cover--owner" aria-hidden="true" />
          <button type="button" className="prof__x" data-close aria-label={t('jobs.close')}><Icon name="x" /></button>
          {pet ? (
            <>
              <div className="prof__head">
                <img className="prof__photo pet-prof__photo" src={pet.img} alt="" />
                <div className="prof__who">
                  <button type="button" className="cab-back" onClick={() => setPetName(null)}><Icon name="arrow-left" size="xs" /> {c.name}</button>
                  <h2 id="clientTitle">{pet.name} {SPECIES_EMOJI[pet.species] || '🐾'}</h2>
                  <p className="prof__role">{[speciesName(t, pet), pet.breed].filter(Boolean).join(' · ')}</p>
                </div>
              </div>
              <div className="prof__body"><PetSections pet={pet} feedFirst /></div>
            </>
          ) : (
            <>
              <div className="prof__head">
                <img className="prof__photo" src={c.img} alt="" />
                <div className="prof__who">
                  <h2 id="clientTitle">{c.name}</h2>
                  <p className="prof__role">{t('own.role')}{c.city ? ` · ${c.city}` : ''}</p>
                  <div className="prof__badges">
                    {c.rated.rating != null
                      ? <span className="pill pill--star">★ {f.num(c.rated.rating)} · {t('cab.orv.fromPros', { n: c.rated.count })}</span>
                      : c.uid && <span className="pill pill--muted">★ {t('cab.orv.none')}</span>}
                    {since && <span className="pill pill--muted"><Icon name="calendar" size="xs" />{t('own.since', { when: since })}</span>}
                    {!c.uid && <span className="pill pill--muted">{t('cab.client.demo')}</span>}
                  </div>
                </div>
              </div>
              <div className="cab-actions">
                <button type="button" className="btn btn--primary btn--sm" onClick={() => { close(); d.messageOwner(c.key, null); }}><Icon name="message-circle" size="sm" /> {t('cab.write')}</button>
                {c.phone && <a className="btn btn--line btn--sm" href={telHref(c.phone)}><Icon name="phone" size="sm" /> {c.phone}</a>}
              </div>
              <div className="prof__body">
                <section>
                  <h3 className="prof__h">{t('own.pets')}{c.pets.length > 0 && <span className="prof__h-n">{c.pets.length}</span>}</h3>
                  {c.pets.length ? (
                    <ul className="cab-pets">{c.pets.map((p) => (
                      <li key={p.name}>
                        <button type="button" onClick={() => setPetName(p.name)}>
                          <img src={p.img} alt="" />
                          <span><b>{SPECIES_EMOJI[p.species] || '🐾'} {p.name}</b><small>{[p.breed, petAge(t, p.birth)].filter(Boolean).join(' · ') || speciesName(t, p)}</small></span>
                          <Icon name="chevron-right" size="sm" />
                        </button>
                      </li>
                    ))}</ul>
                  ) : <p className="prof__empty">{t('cab.pet.none')}</p>}
                </section>
                {/* what other sitters wrote about this owner */}
                {c.reviews.length > 0 && (
                  <section>
                    <h3 className="prof__h">{t('cab.orv.about')}<span className="prof__h-n">{c.reviews.length}</span></h3>
                    <ul className="prof__revs">{c.reviews.slice(0, 3).map((r) => (
                      <li key={r.id}>
                        <div className="prof__rev-head">
                          {r.pro.img ? <img src={r.pro.img} alt="" /> : <span className="prof__rev-ava">{r.pro.name.charAt(0)}</span>}
                          <div><b>{r.pro.name}</b><small>{f.shortDate(r.date)}</small></div>
                          <span className="prof__stars">{'★'.repeat(r.rating)}<i>{'★'.repeat(5 - r.rating)}</i></span>
                        </div>
                        {r.text && <p>{r.text}</p>}
                      </li>
                    ))}</ul>
                  </section>
                )}
                {upcoming.length > 0 && (
                  <section>
                    <h3 className="prof__h">{t('cab.client.withMe')}<span className="prof__h-n">{upcoming.length}</span></h3>
                    <ul className="cab-pets">{upcoming.map((b) => (
                      <li key={b.id}>
                        <button type="button" onClick={() => { close(); setTimeout(() => d.setModal({ visit: b.id }), 250); }}>
                          <img src={b.petImg} alt="" />
                          <span><b>{f.svcName(b.svc)} · {b.pet}</b><small>{f.shortDate(ymd(b.start))} · {hhmm(b.start)}</small></span>
                          <Icon name="chevron-right" size="sm" />
                        </button>
                      </li>
                    ))}</ul>
                  </section>
                )}
              </div>
            </>
          )}
        </>
      )}
    </Modal>
  );
}

/* ---------- One booking ---------- */
export function VisitModal({ id, onClose }) {
  const f = useFmt();
  const d = useDash();
  const { t } = f;
  const last = useRef(null);
  const live = id != null ? d.bookings.find((b) => b.id === id) : null;
  if (live) last.current = live;
  const b = last.current;
  const c = useClient(b?.owner);
  if (!b || !c) return <Modal open={false} onClose={onClose} base="pp-modal">{null}</Modal>;

  const offer = b.offerId ? d.myOffers.find((x) => x.id === b.offerId) : null;
  const req = ownerRequest(offer?.reqId);
  const notes = b.notes || offer?.notes || req?.notes || '';
  const pet = c.pets.find((p) => p.name === b.pet) || { name: b.pet, species: b.species, img: b.petImg };
  const today = ymd(new Date());
  // the owner's checklist for this job (ticks are shared live) — else the usual list for the visit, to go by
  const cl = offer?.reqId != null ? checklistOf(d.mk, offer.reqId) : null;
  const tickable = !!cl && ymd(b.start) <= today && today <= ymd(b.end);
  const items = cl ? cl.items : ['sitting', 'boarding'].includes(b.svc) ? starterChecklist(b.species, t) : [];
  const marks = cl?.done?.[today] || {};
  const mins = Math.round((b.end - b.start) / 60e3);
  const boarding = b.svc === 'boarding';
  const when = `${f.shortDate(ymd(b.start))} · ${hhmm(b.start)}${boarding ? ` – ${f.shortDate(ymd(b.end))}` : `–${hhmm(b.end)}`}`;

  return (
    <Modal open={id != null && !!live} onClose={onClose} base="pp-modal" labelledBy="visitTitle" panelClass="prof">
      <div className="prof__cover" aria-hidden="true" />
      <button type="button" className="prof__x" data-close aria-label={t('jobs.close')}><Icon name="x" /></button>
      <div className="prof__head">
        <img className="prof__photo pet-prof__photo" src={b.petImg} alt="" />
        <div className="prof__who">
          <h2 id="visitTitle">{f.svcName(b.svc)} · {b.pet} {SPECIES_EMOJI[b.species] || ''}</h2>
          <p className="prof__role">{when}</p>
          <div className="prof__badges">
            <span className="pill pill--muted"><Icon name={boarding ? 'bed-double' : 'clock'} size="xs" />{boarding ? t('pro.nights', { n: Math.max(1, Math.round((b.end - b.start) / 864e5)) }) : t('pro.min', { n: mins })}</span>
            <span className="pill pill--muted"><Icon name="home" size="xs" />{t(b.where === 'owner' ? 'pro.atOwner' : 'pro.atMine')}</span>
            {b.visitOf
              ? <span className="pill pill--accent"><Icon name="clipboard-list" size="xs" />{t(b.svc === 'walking' ? 'cab.visit.walkN' : 'cab.visit.visitN', { n: b.visitN, total: b.visitOf })}</span>
              : <span className="pill pill--accent"><Icon name="wallet" size="xs" />{f.money(b.price)}</span>}
          </div>
          {b.visitOf && <OrderLine b={b} />}
        </div>
      </div>

      <div className="prof__body">
        {/* what to know before going in */}
        <ul className="prof__info">
          {b.where === 'owner' && b.address && (
            <li><Icon name="map-pin" size="sm" /><span>{t('cab.visit.address')}</span><b>{b.address} <a className="link-btn" href={mapsUrl(b.address, b.geo)} target="_blank" rel="noreferrer">{t('pro.route')}</a></b></li>
          )}
          {b.code && <li><Icon name="key-round" size="sm" /><span>{t('cab.visit.code')}</span><b>{b.code}</b></li>}
          {b.meds && <li className="is-warn"><Icon name="pill" size="sm" /><span>{t('cab.visit.meds')}</span><b>{b.meds}</b></li>}
          <li><Icon name="user-round" size="sm" /><span>{t('pet.owner')}</span><b>{c.name}{c.phone ? <> · <a className="link-btn" href={telHref(c.phone)}>{c.phone}</a></> : null}</b></li>
        </ul>

        <section>
          <h3 className="prof__h"><Icon name="notebook-pen" size="xs" /> {t('cab.visit.notes')}</h3>
          {notes ? <blockquote className="prof__about">{notes}</blockquote> : <p className="prof__empty">{t('cab.visit.noNotes')}</p>}
        </section>

        {items.length > 0 && (
          <section>
            <h3 className="prof__h"><Icon name="clipboard-check" size="xs" /> {t(cl ? 'cab.visit.checklist' : 'cab.visit.checklistUsual')}</h3>
            <div className="pro-checks pro-checks--list">
              {items.map((it) => (
                <button key={it.id} type="button" className="pro-check" aria-pressed={!!marks[it.id]} disabled={!tickable}
                  onClick={() => market.toggleCheck(offer.reqId, it.id, today)}>
                  <Icon name="check" size="xs" />{it.time && <b className="pro-check__time">{it.time}</b>} <span>{it.text}</span>
                </button>
              ))}
            </div>
            {tickable && <p className="muted" style={{ fontSize: '.75rem', marginTop: '.4rem' }}>{t('pro.cl.ownerSees')}</p>}
          </section>
        )}

        <section className="cab-petbox">
          <h3 className="prof__h">{t('cab.visit.aboutPet', { pet: b.pet })}</h3>
          <PetSections pet={pet} feedFirst />
        </section>

        <div className="cab-actions cab-actions--foot">
          <button type="button" className="btn btn--primary btn--sm" onClick={() => { onClose(); d.messageOwner(b.owner, b.id); }}><Icon name="message-circle" size="sm" /> {t('cab.write')}</button>
          <button type="button" className="btn btn--line btn--sm" onClick={() => { onClose(); setTimeout(() => d.setModal({ client: b.owner }), 250); }}><Icon name="user-round" size="sm" /> {t('cab.visit.ownerProfile')}</button>
        </div>
      </div>
    </Modal>
  );
}
