import { useState } from 'react';
import Icon from '../../../components/Icon.jsx';
import { ACTIVE, SPECIES, SERVICES, groupOf, reqStart } from '../data.js';
import { Stars, sitterOf, useDash, useFmt } from '../shared.jsx';
import VetCases, { useVetRequests, vetTabOf } from '../vet/VetCases.jsx';
import { ownerTodo } from '../../../lib/vet.js';
import OwnerCalendar, { useEvents } from './OwnerCalendar.jsx';
import { routeUrl } from '../../../lib/geo.js';
import { ls } from '../../../lib/utils.js';

export default function Overview() {
  const f = useFmt();
  const d = useDash();
  const { t } = f;
  const [dismissed, setDismissed] = useState([]);

  const h = new Date().getHours();
  const part = h < 12 ? 'morning' : h < 18 ? 'afternoon' : 'evening';
  const active = d.requests.filter((r) => ACTIVE.includes(r.status));
  const unread = d.convs.reduce((s, c) => s + c.unread, 0);
  // who has to move on each active request (data.js groupOf): me first, then the ones waiting for others, then booked
  const ORDER = { need: 0, wait: 1, ok: 2 };
  const sorted = active.slice().sort((a, b) => ORDER[groupOf(a)] - ORDER[groupOf(b)] || reqStart(a) - reqStart(b));
  const n = { need: 0, wait: 0, ok: 0 };
  active.forEach((r) => { n[groupOf(r)] += 1; });
  // vet visits are listed among the requests too: count them the same way
  useVetRequests().filter((c) => vetTabOf(c) === 'active').forEach((c) => { n[ownerTodo(c) ? 'need' : c.status === 'new' ? 'wait' : 'ok'] += 1; });
  const need = sorted.filter((r) => groupOf(r) === 'need');
  const prompt = d.requests.find((x) => x.status === 'completed' && !x.review && !dismissed.includes(x.id));

  return (
    <section className="dash-view">
      <div className="dash-head">
        <div>
          <p className="muted" style={{ fontSize: '.875rem' }}>{new Intl.DateTimeFormat(f.locale, { weekday: 'long', month: 'long', day: 'numeric' }).format(new Date())}</p>
          <h1 className="dash-h1"><span>{t('dash.greet.' + part, { name: d.profile.first })}</span> 👋</h1>
        </div>
        <button type="button" className="btn btn--primary btn--lg" onClick={d.requestNew}><Icon name="plus" size="sm" /> <span>{t('dash.newRequest')}</span></button>
      </div>

      {/* first: whom to take where and when this week (or who comes to me) — folds into one line */}
      <OwnerCalendar />

      {need.length > 0 && <NeedPanel list={need} />}

      <VetCases />

      <div className="dash-stats">
        <NextBooking />
        <button type="button" className={`card card--line card--hover dash-stat${n.need ? ' dash-stat--need' : ''}`} onClick={() => d.go('requests')}>
          <span className="tile tile--secondary"><Icon name="clipboard-list" /></span>
          <b>{n.need + n.wait + n.ok}</b>
          <span>{t('dash.activeReq')}</span>
          <small className="dash-stat__split">
            {n.need > 0 && <span className="is-need">{t('dash.sum.need', { n: n.need })}</span>}
            {n.wait > 0 && <span>{t('dash.sum.wait', { n: n.wait })}</span>}
            {n.ok > 0 && <span className="is-ok">{t('dash.sum.ok', { n: n.ok })}</span>}
          </small>
        </button>
        <button type="button" className="card card--line card--hover dash-stat" onClick={() => d.go('messages')}>
          <span className="tile tile--accent"><Icon name="messages-square" /></span>
          <b>{unread}</b>
          <span>{t('dash.unread')}</span>
          <small>{t('dash.openInbox')}</small>
        </button>
      </div>

      {prompt && (
        <div className="card card--line dash-review-prompt">
          <img src={sitterOf(prompt)?.img} alt="" />
          <div className="dash-review-prompt__text">
            <b>{t('dash.rev.prompt.t', { name: sitterOf(prompt)?.name })}</b>
            <small>{t('dash.rev.prompt.d', { service: f.svcName(prompt.svc), date: f.dateRange(prompt.from, prompt.to) })}</small>
          </div>
          <Stars n={0} />
          <div className="dash-review-prompt__actions">
            <button type="button" className="btn btn--soft btn--xs" onClick={() => setDismissed((x) => [...x, prompt.id])}>{t('dash.rev.later')}</button>
            <button type="button" className="btn btn--primary btn--xs" onClick={() => d.openReview(prompt.id)}><Icon name="star" size="xs" /> {t('dash.rev.leave')}</button>
          </div>
        </div>
      )}

      <div className="dash-row">
        <h2 className="dash-h2">{t('dash.myPets')}</h2>
        <button type="button" className="link-btn" onClick={() => d.openModal('pet')}><Icon name="plus" size="sm" /> <span>{t('dash.addPet')}</span></button>
      </div>
      <div className="dash-pets-grid">
        {d.pets.map((p, i) => (
          // click → the pet's full profile in "My pets" (same as picking it in the global search)
          <article key={i} className="card card--line card--hover dash-pet dash-pet--link" role="button" tabIndex={0} aria-label={p.name}
            onClick={() => { d.go('pets'); d.setScrollPet({ i }); }}
            onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); d.go('pets'); d.setScrollPet({ i }); } }}>
            <div className="dash-pet__photo"><img src={p.photos[0]} alt={p.name} loading="lazy" /><span className="pill pill--glass"><Icon name="images" size="xs" /> {p.photos.length}</span></div>
            <div className="dash-pet__body">
              <div className="dash-row" style={{ margin: 0 }}><h3>{p.name} {SPECIES[p.species]}</h3><span className="pill pill--muted">{t('dash.' + p.sex)}</span></div>
              <p>{f.petLine(p)}</p>
              <div className="dash-tags">{p.traits.slice(0, 3).map((k) => <span key={k} className="pill pill--accent">{t('dash.trait.' + k)}</span>)}</div>
            </div>
          </article>
        ))}
        <button type="button" className="dash-add" onClick={() => d.openModal('pet')}>
          <span className="tile tile--muted"><Icon name="plus" size="lg" /></span>{t('dash.addAPet')}
        </button>
      </div>

    </section>
  );
}

/* The next thing in my calendar (the same events as "My calendar": an ongoing walk order's next walk, a vet visit, a
   stay's drop-off / pick-up): what to do, when, where (the provider's place, or "at your home"), who — route, chat, cancel */
function NextBooking() {
  const f = useFmt();
  const d = useDash();
  const { t } = f;
  const events = useEvents();
  const at = (e) => new Date(`${e.day}T${e.time || '23:59'}`).getTime();
  const next = events.find((e) => at(e) > Date.now() - 30 * 60e3);

  if (!next) {
    return (
      <div className="card card--line dash-next dash-next--empty">
        <span className="tile tile--muted"><Icon name="calendar-x" /></span>
        <h3 style={{ fontSize: '1.125rem', fontWeight: 700 }}>{t('dash.noUpcoming')}</h3><p>{t('dash.noUpcomingD')}</p>
      </div>
    );
  }

  const mins = Math.round((at(next) - Date.now()) / 60000);
  const rtf = new Intl.RelativeTimeFormat(f.locale, { numeric: 'auto' });
  const rel = Math.abs(mins) < 90 ? rtf.format(mins, 'minute') : Math.abs(mins) < 48 * 60 ? rtf.format(Math.round(mins / 60), 'hour') : rtf.format(Math.round(mins / 1440), 'day');
  const req = next.vetCase ? null : d.requests.find((r) => r.id === next.id);
  const home = next.kind === 'comes';
  const where = home ? t('ocal.atHome') : next.address;

  return (
    <div className="card card--line dash-next">
      <div className="dash-next__top"><span className="pill pill--accent"><span className="pill__dot" /> {t('dash.next')}</span><span className="muted">{rel}</span></div>
      <div className="dash-next__body">
        <img src={next.petImg || next.who.img} alt="" />
        <div style={{ minWidth: 0 }}>
          <h3>{t('ocal.k.' + next.kind, { pet: next.pet, name: next.who.name || t('ocal.pro') })}</h3>
          <p className="dash-meta"><Icon name="clock" size="xs" /> <span>{f.relDay(next.day)}{next.time ? ', ' + next.time : ''}{next.end ? ' – ' + next.end : ''} · {f.svcName(next.svc)}</span></p>
          {where && <p className="dash-meta"><Icon name={home ? 'house' : 'map-pin'} size="xs" /> <span>{where}</span></p>}
        </div>
      </div>
      <div className="dash-next__foot">
        <div className="dash-next__who">{next.who.img && <img src={next.who.img} alt="" />}<span>{next.who.name}</span></div>
        <div className="dash-next__actions">
          {!home && (next.address || next.geo) && <a className="btn btn--soft btn--xs" href={routeUrl(next.address, next.geo)} target="_blank" rel="noreferrer"><Icon name="navigation" size="xs" /> {t('ocal.route')}</a>}
          {next.conv && <button type="button" className="btn btn--soft btn--xs" onClick={() => { d.go('messages'); setTimeout(() => d.openConv(next.conv), 0); }}><Icon name="message-circle" size="xs" /> {t('dash.message')}</button>}
          {next.vetCase && <button type="button" className="btn btn--soft btn--xs" onClick={() => d.openModal({ vetCase: next.vetCase })}>{t('ocal.open')}</button>}
          {req?.status === 'confirmed' && <button type="button" className="btn btn--ghost-danger btn--xs" onClick={() => d.openCancel(req.id)}><Icon name="x-circle" size="xs" /> {t('dash.cancel.btn')}</button>}
        </div>
      </div>
    </div>
  );
}

/* "Waiting for your decision": every active request that can't move on without me, with the one thing to do */
function NeedPanel({ list }) {
  const f = useFmt();
  const d = useDash();
  const { t } = f;
  const who = (r) => r.pro?.name || r.invitePro?.name || '';
  const row = (r) => (r.proCancel && !r.proCancel.seen
    ? [t('dash.need.proCancel', { name: r.proCancel.pro.name, reason: t('pro.bc.r.' + r.proCancel.reason) }) + ' ' + t(r.offers ? 'dash.need.proCancelOffers' : 'dash.need.proCancelWait', { n: r.offers || 0 }),
      r.offers ? t('dash.need.offersBtn') : t('dash.need.gotIt'), () => { d.seeProCancel(r); if (r.offers) d.openOffers(r.id); }]
    : r.status === 'offers'
    ? [t('dash.need.offers', { n: r.offers || 0 }), t('dash.need.offersBtn'), () => (r.shared ? d.openOffers(r.id) : d.go('messages'))]
    : r.status === 'awaiting' ? [t('dash.need.awaiting', { name: who(r) }), t('dash.need.awaitingBtn'), () => d.go('requests')]
    : [t('dash.need.declined', { name: who(r) }), t('dash.need.declinedBtn'), () => d.publishInvited(r)]);
  // folded: the head and one line of who is waiting; remembered per account as the ids it was folded with,
  // so a new decision opens it again (it must not hide something new that blocks a booking)
  const foldKey = `petpals:u:${d.uid}:needFolded`;
  const [foldedIds, setFoldedIds] = useState(() => ls.get(foldKey, null));
  const folded = Array.isArray(foldedIds) && list.every((r) => foldedIds.includes(r.id));
  const toggle = () => { const v = folded ? null : list.map((r) => r.id); ls.set(foldKey, v); setFoldedIds(v); };
  return (
    <section className={`card card--line dash-need${folded ? ' is-folded' : ''}`} aria-labelledby="needTitle">
      <div className="dash-need__head">
        <span className="tile dash-need__tile"><Icon name="bell-ring" /></span>
        <div className="dash-need__ttl"><h2 id="needTitle">{t('dash.need.title')} <span className="dash-need__n">{list.length}</span></h2>
          <p>{folded ? list.map((r) => `${f.svcName(r.svc)} · ${r.pet}`).join(', ') : t('dash.need.lead')}</p></div>
        <button type="button" className="ocal__fold" aria-expanded={!folded} aria-controls="needList" onClick={toggle}>
          {t(folded ? 'ocal.show' : 'ocal.hide')} <Icon name={folded ? 'chevron-down' : 'chevron-up'} size="xs" />
        </button>
      </div>
      {!folded && <ul className="dash-need__list" id="needList">
        {list.map((r) => {
          const [text, btn, run] = row(r);
          return (
            <li key={r.id} className={`rqa-k-${r.svc}${r.proCancel && !r.proCancel.seen ? ' is-cancel' : ''}`}>
              <span className="tile dash-need__svc"><Icon name={SERVICES[r.svc]?.icon || 'paw-print'} size="sm" /></span>
              <span className="dash-need__body">
                <b>{f.svcName(r.svc)} · {r.pet}</b> <small>{f.dateRange(r.from, r.to)}</small>
                <span>{text}</span>
              </span>
              <button type="button" className={`btn btn--xs ${btn === t('dash.need.gotIt') ? 'btn--soft' : 'btn--primary'}`} onClick={run}>{btn} <Icon name={btn === t('dash.need.gotIt') ? 'check' : 'arrow-right'} size="xs" /></button>
            </li>
          );
        })}
      </ul>}
    </section>
  );
}
