/* «Заявки» of a vet clinic: owners' requests to this clinic and their open requests "to clinics nearby" that reach it
   (lib/vet.js: they live in the vet store, not in the job feed the other cabinets show here). New ones first, then the ones
   waiting for the owner after my estimate. A click opens the case on the Board, where the estimate form is. */
import { useState } from 'react';
import Icon from '../../components/Icon.jsx';
import { useDash, useFmt } from '../dashboard/shared.jsx';
import { patientPlace, rangeOf, reaches, useVet, viewForClinic } from '../../lib/vet.js';
import { useAgo } from './Board.jsx';

/** The requests this clinic sees, as it sees them (an open request I answered = 'est') */
export function clinicRequests(v, id) {
  return v.cases.filter((c) => ['new', 'est'].includes(c.status) && (c.clinicId === id || reaches(c, id))).map((c) => viewForClinic(c, id));
}

export default function VetRequests() {
  const d = useDash();
  const f = useFmt();
  const { t } = f;
  const ago = useAgo();
  const v = useVet();
  const all = clinicRequests(v, d.me.id);
  const fresh = all.filter((c) => c.status === 'new').sort((a, b) => (b.urgency === 'today') - (a.urgency === 'today') || b.createdAt - a.createdAt);
  const sent = all.filter((c) => c.status === 'est').sort((a, b) => (b.estimate?.at || 0) - (a.estimate?.at || 0));
  const [tab, setTab] = useState(fresh.length || !sent.length ? 'new' : 'est');
  const list = tab === 'new' ? fresh : sent;
  const openCase = (c) => { d.setVetSel(c.id); d.go('board'); };

  return (
    <section className="dash-view vt">
      <div className="dash-head"><div><h1 className="dash-h1">{t('pro.nav.requests')}</h1><p className="muted" style={{ fontSize: '.875rem' }}>{t('vet.rq.lead')}</p></div></div>
      <div className="dash-chips" style={{ marginBottom: '1rem' }}>
        <button type="button" className="chip chip--sm" aria-pressed={tab === 'new'} onClick={() => setTab('new')}>{t('vet.col.new')} <span className="muted">{fresh.length}</span></button>
        <button type="button" className="chip chip--sm" aria-pressed={tab === 'est'} onClick={() => setTab('est')}>{t('vet.rq.waiting')} <span className="muted">{sent.length}</span></button>
      </div>
      {list.length ? (
        <div className="vt-rq">
          {list.map((c) => { const r = c.estimate ? rangeOf(c.estimate.lines) : null; return (
            <button key={c.id} type="button" className={`card card--line vt-rq__it${c.urgency === 'today' && c.status === 'new' ? ' is-hot' : ''}`} onClick={() => openCase(c)}>
              <img src={c.pet.img} alt="" />
              <span className="vt-rq__main">
                <b>{c.pet.name} <small className="muted">· {[c.owner?.name, c.pet.breed].filter(Boolean).join(' · ')}</small></b>
                {c.text && <span className="vt-rq__q">«{c.text}»</span>}
                <span className="vt-rq__tags">
                  {c.urgency === 'today' && <span className="pill pill--red"><Icon name="siren" size="xs" /> {t('vet.urg.today')}</span>}
                  {(() => { const pl = patientPlace(c, d.me.id); return pl && (pl.city || pl.km != null) ? <span className="pill pill--muted"><Icon name="map-pin" size="xs" /> {[pl.city, pl.km != null && t('vet.pl.kmAbout', { km: f.num(pl.km) })].filter(Boolean).join(' · ')}</span> : null; })()}
                  {r && <span className="pill pill--amber">{r.hi > r.lo ? `${f.money(r.lo)}–${f.money(r.hi)}` : f.money(r.lo)}</span>}
                  <span className="muted">{ago(c.status === 'est' ? c.estimate?.at || c.createdAt : c.createdAt)}</span>
                </span>
              </span>
              <span className="vt-rq__go">{c.status === 'new' ? t('vet.b.estimate') : t('vet.rq.open')} <Icon name="chevron-right" size="xs" /></span>
            </button>
          ); })}
        </div>
      ) : <div className="card card--line vt-empty"><Icon name="inbox" /><p>{tab === 'new' ? t('vet.col.empty.new') : t('vet.rq.noneEst')}</p></div>}
    </section>
  );
}
