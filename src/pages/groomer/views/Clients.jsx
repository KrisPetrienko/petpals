/* Clients & pets: searchable list + pet card with editable notes and the visit history (before/after). */
import { useEffect, useState } from 'react';
import AddressPicker from '../../../components/AddressPicker.jsx';
import Icon from '../../../components/Icon.jsx';
import ShowMore, { useShowMore } from '../../../components/ShowMore.jsx';
import { readAccount } from '../../../lib/account.js';
import { phoneHit, ymd, speciesName } from '../../../lib/utils.js';
import { useDash, useFmt } from '../../dashboard/shared.jsx';
import { clientIdOf } from '../../provider/core.jsx';
import { SPECIES_EMOJI, hhmm, mapsUrl, ownerOf } from '../../provider/shared.jsx';
import { SIZES } from '../data.js';
import { ArchiveItem, ArchivedBanner, MoreMenu, freeSlots, useSvcLabel } from '../shared.jsx';

const tel = (phone) => 'tel:' + String(phone).split(' ').join('');

export default function Clients() {
  const f = useFmt();
  const d = useDash();
  const { t } = f;
  const [q, setQ] = useState('');
  const [tab, setTab] = useState('active'); // active · archive (deleted cards are never listed)
  const sel = d.clients[d.selClient];
  useEffect(() => { if (sel && !sel.deletedAt) setTab(sel.archivedAt ? 'archive' : 'active'); }, [d.selClient, sel?.archivedAt]); // eslint-disable-line react-hooks/exhaustive-deps
  const all = Object.entries(d.clients).filter(([, c]) => !c.deletedAt);
  const nArc = all.filter(([, c]) => c.archivedAt).length;
  const entries = all
    .filter(([, c]) => !!c.archivedAt === (tab === 'archive'))
    .filter(([, c]) => [c.pet, c.breed, ownerOf(c.owner).name].join(' ').toLowerCase().includes(q.trim().toLowerCase()) || phoneHit(c.phone, q))
    .sort((a, b) => a[1].pet.localeCompare(b[1].pet));
  const selId = entries.some(([k]) => k === d.selClient) ? d.selClient : entries[0]?.[0];

  return (
    <section className="dash-view">
      <div className="dash-head">
        <div><h1 className="dash-h1">{t('gr.nav.clients')}</h1><p className="dash-lead">{t('gr.cl.lead')}</p></div>
        <div className="pro-head-actions pro-head-actions--calm">
          <button type="button" className="btn btn--primary" onClick={() => d.openAppt({ preset: { clientOnly: true } })}><Icon name="user-plus" size="sm" /> {t('gr.cl.new')}</button>
        </div>
      </div>
      <div className="gr-clients">
        <div className="card card--line pro-panel">
          <div className="field field--pill" style={{ marginBottom: '.75rem' }}><Icon name="search" size="sm" /><div className="field__body">
            <input type="search" placeholder={t('gr.cl.search')} aria-label={t('gr.cl.search')} value={q} onChange={(e) => setQ(e.target.value)} />
          </div></div>
          <div className="gr-seg tr-stu-tabs" role="tablist">
            <button type="button" role="tab" aria-selected={tab === 'active'} aria-pressed={tab === 'active'} onClick={() => setTab('active')}>{t('arc.tabMain')} <span className="muted">{all.length - nArc}</span></button>
            <button type="button" role="tab" aria-selected={tab === 'archive'} aria-pressed={tab === 'archive'} onClick={() => setTab('archive')}><Icon name="archive" size="xs" /> {t('arc.tab')} <span className="muted">{nArc}</span></button>
          </div>
          <div className="gr-client-list">
            {entries.map(([id, c]) => (
              <button key={id} type="button" className="gr-client" aria-current={id === selId} onClick={() => d.setSelClient(id)}>
                <img src={c.img} alt="" />
                <span style={{ minWidth: 0 }}>
                  <b>{c.pet} {SPECIES_EMOJI[c.species] || ''}</b>
                  <small>{ownerOf(c.owner).name} · {c.history.length ? t('gr.cl.last', { date: f.shortDate(c.history[0].date) }) : t('gr.cl.never')}</small>
                </span>
              </button>
            ))}
            {!entries.length && <p className="pro-empty">{tab === 'archive' && !q ? t('arc.empty') : t('gr.cl.empty')}</p>}
          </div>
        </div>
        {selId && <ClientCard key={selId} id={selId} />}
      </div>
    </section>
  );
}

function ClientCard({ id }) {
  const f = useFmt();
  const d = useDash();
  const svcLabel = useSvcLabel();
  const { t } = f;
  const c = d.clients[id];
  const owner = ownerOf(c.owner);
  // the card's notes; memo = the groomer's own free notes for next time (blade, shampoo, how the last visit went…)
  const saved = { allergies: c.allergies || '', size: c.size, memo: c.memo || '' };
  const [notes, setNotes] = useState(saved);
  useEffect(() => { setNotes(saved); }, [c.allergies, c.size, c.memo]); // eslint-disable-line react-hooks/exhaustive-deps
  const dirty = JSON.stringify(notes) !== JSON.stringify(saved);
  const upcoming = d.appts.filter((a) => a.client === id && a.start > new Date() && a.status === 'booked').sort((a, b) => a.start - b.start);
  const lastServices = c.history[0]?.services || [];
  // the owner's address: shown in the facts, edited in place with the one AddressPicker
  const [addrEdit, setAddrEdit] = useState(null); // null = not editing, else the draft place
  useEffect(() => { setAddrEdit(null); }, [id]);
  // a PetPals owner: the address from their profile, until the groomer writes their own; a manual client: what the groomer typed
  const ownerUid = clientIdOf(c.owner, d.mk);
  const prof = ownerUid ? readAccount(ownerUid).profile || {} : {};
  const fromSite = !(c.address && c.address.addr) && !!String(prof.addr || '').trim();
  const place = c.address && c.address.addr ? c.address : fromSite ? { addr: prof.addr, unit: prof.unit || '', zip: prof.zip || '', city: prof.city || '', country: prof.country, geo: prof.geo || null, precision: prof.precision || null } : null;
  const placeText = place ? [place.addr, place.unit, [place.zip, place.city].filter(Boolean).join(' ')].map((x) => String(x || '').trim()).filter(Boolean).join(', ') : '';
  const salon = d.account?.profile || {};
  const visits = useShowMore(c.history, 5); // the latest visits; older ones behind "Show N more", so the card does not grow forever
  useEffect(() => { visits.setAll(false); }, [id]); // eslint-disable-line react-hooks/exhaustive-deps

  function bookAgain() {
    // first free slot within working hours over the next two weeks
    let date = ymd(new Date()), slot = null;
    for (let i = 0; i < 14 && !slot; i++) {
      const x = new Date(); x.setDate(x.getDate() + i);
      // a free window as long as the services take (a 90-min full groom must not run into the next visit)
      const len = Math.max(15, lastServices.reduce((m, k) => m + (d.prices[k]?.min || 0), 0) || 60);
      slot = freeSlots(ymd(x), d.appts, d.blocked, d.hours, 15, len)[0] || null;
      if (slot) date = ymd(x);
    }
    d.openAppt({ preset: { client: id, services: lastServices, date, time: slot ? hhmm(slot) : '10:00' } });
  }

  return (
    <div className="card card--line pro-panel" style={{ display: 'flex', flexDirection: 'column', gap: '1.25rem', minWidth: 0 }}>
      {/* The pet and its people at a glance: photo, name, breed / size / allergy, then four facts and the actions */}
      {c.archivedAt && <ArchivedBanner t={t} pet={c.pet} date={f.shortDate(c.archivedAt)} onRestore={() => d.restoreClient(id)} onDelete={() => d.deleteClient(id)} />}
      <div className="gr-ch">
        <div className="gr-ch__top">
          <img className="gr-ch__photo" src={c.img} alt="" />
          <div className="gr-ch__who">
            <h2>{c.pet} <span aria-hidden="true">{SPECIES_EMOJI[c.species] || ''}</span></h2>
            <p>{[c.breed, speciesName(t, c)].filter(Boolean).join(' · ')}</p>
            <div className="gr-ch__tags">
              <span className="pill pill--secondary"><Icon name="ruler" size="xs" /> {t('gr.size.' + c.size)}</span>
              {c.allergies && <span className="pill pill--red"><Icon name="alert-triangle" size="xs" /> {c.allergies}</span>}
            </div>
          </div>
        </div>

        <div className="gr-ch__facts">
          <div>
            <small>{t('gr.cl.owner')}</small>
            <span className="gr-ch__owner"><img src={owner.img} alt="" /><b>{owner.name}</b></span>
          </div>
          <div>
            <small>{t('gr.appt.phone')}</small>
            {c.phone ? <a href={tel(c.phone)}><b>{c.phone}</b></a> : <b className="is-muted">{t('gr.cl.noPhone')}</b>}
          </div>
          <div>
            <small>{t('gr.cl.visitsH')}</small>
            <b>{c.history.length}</b>
            <em>{c.history.length ? t('gr.cl.lastShort', { date: f.shortDate(c.history[0].date) }) : t('gr.cl.none')}</em>
          </div>
          <div>
            <small>{t('gr.cl.nextH')}</small>
            {upcoming[0]
              ? <button type="button" className="gr-ch__next" onClick={() => d.openAppt({ id: upcoming[0].id })}><b>{f.shortDate(ymd(upcoming[0].start))}, {hhmm(upcoming[0].start)}</b><em>{svcLabel(upcoming[0].services)}</em></button>
              : <b className="is-muted">—</b>}
          </div>
          <div className="gr-ch__addr">
            <small>{t('gr.addr.label')}{fromSite && <span className="gr-ch__addr-src"> · {t('gr.addr.fromSite')}</span>}</small>
            <div className="gr-ch__addr-row">
              <Icon name="map-pin" size="sm" />
              {placeText ? <b title={placeText}>{placeText}</b> : <b className="is-muted">{t('gr.addr.none')}</b>}
              <span className="gr-ch__addr-acts">
                {placeText && (
                  <a className="icon-btn icon-btn--plain icon-btn--sm" target="_blank" rel="noreferrer" title={t('vp.route')} aria-label={t('vp.route')}
                    href={mapsUrl(placeText, place.geo)}><Icon name="navigation" size="sm" /></a>
                )}
                {!c.archivedAt && addrEdit == null && (
                  <button type="button" className="btn btn--line btn--xs" onClick={() => setAddrEdit(place || { addr: '', unit: '', zip: '', city: salon.city || '', country: salon.country })}>
                    <Icon name={placeText ? 'pen-line' : 'plus'} size="xs" /> {t(placeText ? 'gr.addr.edit' : 'gr.addr.add')}
                  </button>
                )}
              </span>
            </div>
          </div>
        </div>

        {addrEdit != null && (
          <div className="gr-ch__addr-edit">
            <AddressPicker id={'gcl-' + id} value={addrEdit} near={salon.geo} country={addrEdit.country || salon.country || undefined}
              locate={false} onChange={(patch) => setAddrEdit((x) => ({ ...x, ...patch }))} />
            <p className="gr-ch__addr-note"><Icon name="lock" size="xs" /> {t('gr.addr.note')}</p>
            <div className="gr-ch__addr-foot">
              {placeText && !fromSite && <button type="button" className="btn btn--ghost-danger btn--sm" onClick={() => { d.setOwnerAddress(c.owner, null); setAddrEdit(null); }}>{t('gr.addr.remove')}</button>}
              <button type="button" className="btn btn--line btn--sm" onClick={() => setAddrEdit(null)}>{t('dash.cancel')}</button>
              <button type="button" className="btn btn--primary btn--sm" disabled={!String(addrEdit.addr || '').trim()}
                onClick={() => { d.setOwnerAddress(c.owner, { ...addrEdit, addr: addrEdit.addr.trim() }); setAddrEdit(null); }}>
                <Icon name="check" size="sm" /> {t('dash.save')}
              </button>
            </div>
          </div>
        )}

        {d.isOffline(c.owner) && <p className="gr-offline"><Icon name="notebook-pen" size="xs" /> {t('pro.offline.note')}</p>}
        <div className="gr-ch__actions">
          {!c.archivedAt && <button type="button" className="btn btn--primary btn--sm" onClick={bookAgain}><Icon name="calendar-plus" size="sm" /> {t(c.history.length ? 'gr.cl.book' : 'gr.cl.bookFirst')}</button>}
          {!c.archivedAt && <button type="button" className="btn btn--soft btn--sm" onClick={() => d.openAppt({ preset: { petFor: id } })}><Icon name="plus" size="sm" /> {t('gr.cl.addPet')}</button>}
          {c.phone && <a className="btn btn--soft btn--sm" href={tel(c.phone)}><Icon name="phone" size="sm" /> {t('gr.act.call')}</a>}
          {!d.isOffline(c.owner) && <button type="button" className="btn btn--soft btn--sm" onClick={() => d.messageOwner(c.owner, null)}><Icon name="message-circle" size="sm" /> {t('gr.act.message')}</button>}
          {!c.archivedAt && (
            <MoreMenu label={t('gr.act.more')}>
              <ArchiveItem t={t} pet={c.pet} upcoming={upcoming} fmtDate={(a) => f.shortDate(ymd(a.start))} toast={d.toast} onArchive={() => d.archiveClient(id)} />
            </MoreMenu>
          )}
        </div>
      </div>

      {/* more than one visit ahead: the rest under the card */}
      {upcoming.length > 1 && (
        <div className="dash-tags">
          {upcoming.slice(1).map((x) => (
            <button key={x.id} type="button" className="pill pill--accent" onClick={() => d.openAppt({ id: x.id })}>
              <Icon name="calendar-check" size="xs" /> {f.shortDate(ymd(x.start))} {hhmm(x.start)} · {svcLabel(x.services)}
            </button>
          ))}
        </div>
      )}

      <form className="dash-form" style={{ padding: 0 }} onSubmit={(e) => { e.preventDefault(); d.updateClient(id, notes); }}>
        <div>
          <h3><Icon name="notebook-pen" size="sm" /> <span>{t('gr.notes')}</span></h3>
          <p className="dash-label">{t('gr.size')}</p>
          <div className="dash-chips" style={{ marginBottom: '.75rem' }}>
            {SIZES.map((s) => <button key={s} type="button" className="chip" aria-pressed={notes.size === s} onClick={() => setNotes((n) => ({ ...n, size: s }))}>{t('gr.size.' + s)}</button>)}
          </div>
          <div className="dash-grid-2">
            <div className="field dash-span-2"><Icon name="alert-triangle" /><div className="field__body"><label htmlFor="clAll">{t('gr.allergies')}</label>
              <input id="clAll" className="gr-field-empty" placeholder={t('gr.cl.allPh')} value={notes.allergies} onChange={(e) => setNotes((n) => ({ ...n, allergies: e.target.value }))} /></div></div>
            <div className="field field--top dash-span-2"><Icon name="pen-line" /><div className="field__body"><label htmlFor="clMemo">{t('gr.cl.memo')}</label>
              <textarea id="clMemo" rows="3" maxLength={1000} className="gr-field-empty" placeholder={t('gr.cl.memoPh')} value={notes.memo} onChange={(e) => setNotes((n) => ({ ...n, memo: e.target.value }))} /></div></div>
          </div>
        </div>
        <div className="dash-form__foot">
          <button type="button" className="btn btn--line btn--sm" disabled={!dirty} onClick={() => setNotes(saved)}>{t('dash.cancel')}</button>
          <button type="submit" className="btn btn--primary btn--sm" disabled={!dirty}><Icon name="check" size="sm" /> {t('gr.cl.save')}</button>
        </div>
      </form>

      <div>
        <h3 className="dash-h2" style={{ fontSize: '1rem', marginBottom: '.6rem' }}>{t('gr.cl.history')}</h3>
        <div className="gr-history">
          {visits.rows.map((h, i) => (
            <div key={i} className="gr-history__item">
              <div style={{ flex: 1, minWidth: '10rem' }}>
                <b style={{ fontSize: '.9rem' }}>{f.longDate(h.date)}</b>
                <p className="pro-meta"><span><Icon name="scissors" size="xs" />{svcLabel(h.services)}</span><span><Icon name="wallet" size="xs" />{f.money(h.price)}</span></p>
              </div>
              {(h.before || h.after) && (
                <div className="gr-ba">
                  {h.before && <figure><img src={h.before} alt="" /><figcaption>{t('gr.before')}</figcaption></figure>}
                  {h.after && <figure><img src={h.after} alt="" /><figcaption>{t('gr.after')}</figcaption></figure>}
                </div>
              )}
            </div>
          ))}
          {!c.history.length && <p className="pro-empty">{t('gr.cl.never')}</p>}
          <ShowMore more={visits} className="dash-table__more gr-history__more" />
        </div>
      </div>
    </div>
  );
}
