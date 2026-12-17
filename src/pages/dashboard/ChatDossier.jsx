/* The dossier next to a chat — the same blocks in every cabinet:
   who (the pet for a provider, the provider for an owner) · the order with its steps (request → confirmed → paid → done → review)
   · when and where · payment · the cabinet's own blocks (course and homework, groomer's notes, care list…) · actions.
   No order with this person yet: their request (or "no order yet") instead of the steps.
   Several orders: tabs, the nearest one first; finished ones under "Past".
   Each cabinet adds its blocks / actions through msgConfig.dossier(info, d) → { img?, sub?, blocks?: [{ title, text, pct? }], actions?: [{ icon, label, onClick }] }. */
import { useEffect, useState } from 'react';
import Icon from '../../components/Icon.jsx';
import { offerEur, useMarket } from '../../lib/market.js';
import { paymentOf } from '../../lib/payments.js';
import { reviewOf } from '../../lib/reviews.js';
import { useVet } from '../../lib/vet.js';
import { useI18n } from '../../i18n/I18nProvider.jsx';
import { useDash, useFmt } from './shared.jsx';

const STEPS = ['req', 'ok', 'paid', 'done', 'review'];
const GONE = ['void', 'refused', 'declined', 'cancelled', 'expired'];

/* A booked order with this person that is not finished yet (accepted, not done): such a chat can't go to the archive.
   An offer nobody accepted yet is not an order. */
export function openOrders(mk, convs) {
  return convs.map((c) => mk.offers.find((x) => x.id === c.offerId)).filter((o) => {
    if (!o || o.status !== 'accepted') return false;
    const p = paymentOf(mk, o.id);
    return !(p && p.status !== 'refunded' && ['done', 'captured'].includes(p.status));
  }).sort((a, b) => String(a.from).localeCompare(String(b.from)));
}

export default function ChatDossier({ g, pro }) {
  const f = useFmt();
  const d = useDash();
  const { t } = f;
  const mk = useMarket();
  const vet = useVet();
  const { locale } = useI18n();
  const cfg = d.msgConfig || {};
  const [pick, setPick] = useState(0);
  useEffect(() => setPick(0), [g.key]);

  // the orders behind this person's chats: running ones by date (nearest first), then the finished ones
  const stepOf = (o) => {
    const p = paymentOf(mk, o.id);
    const paid = p && p.status !== 'refunded';
    return 1 + (o.status === 'accepted' ? 1 : 0) + (o.status === 'accepted' && paid ? 1 : 0)
      + (paid && ['done', 'captured'].includes(p.status) ? 1 : 0) + (paid && reviewOf(mk, o.id) ? 1 : 0);
  };
  const all = g.convs.map((c) => ({ c, o: mk.offers.find((x) => x.id === c.offerId) }))
    .filter((x) => x.o && !GONE.includes(x.o.status))
    .map((x) => ({ ...x, step: stepOf(x.o) }));
  const running = all.filter((x) => x.step < 4).sort((a, b) => String(a.o.from).localeCompare(String(b.o.from)));
  const past = all.filter((x) => x.step >= 4).sort((a, b) => String(b.o.from).localeCompare(String(a.o.from)));
  const tabs = running.length ? running : past.slice(0, 1);
  const cur = tabs[Math.min(pick, tabs.length - 1)] || null;
  const conv = cur?.c || g.last?.conv || g.convs[0];
  const o = cur?.o;
  const tp = o ? { svc: o.svc, pet: o.pet, from: o.from, to: o.to } : conv.topic || null;
  const extra = cfg.dossier?.({ pet: tp?.pet, owner: g.head.name, conv, offer: o || null }, d) || {};

  // who: the pet (provider) or the provider (owner)
  const myPet = !pro && tp?.pet ? (d.pets || []).find((p) => p.name === tp.pet) : null;
  const top = pro
    ? { img: extra.img || o?.petImg || null, title: tp?.pet || g.head.name, sub: [extra.sub, t('dash.dos.ownerOf', { name: g.head.name })].filter(Boolean).join(' · '), round: false }
    : { img: g.head.img, title: g.head.name, sub: [tp && f.svcName(tp.svc), conv.rating != null && '★ ' + f.rating(conv.rating)].filter(Boolean).join(' · '), round: true };
  const actions = [
    ...(extra.actions || []),
    ...(!pro ? [{ icon: 'user-round', label: t('dash.msg.profile'), onClick: () => d.openProfile({ convId: conv.id }) }] : []),
    ...(pro && cfg.onPerson ? [{ icon: 'user-round', label: t('dash.msg.profile'), onClick: () => cfg.onPerson(conv) }] : []),
  ];

  const p = o ? paymentOf(mk, o.id) : null;
  const amount = p?.amount ?? (o ? offerEur(o) : null);
  const payKey = !o ? null : p?.status === 'refunded' ? 'refunded' : p && ['done', 'captured'].includes(p.status) ? 'captured'
    : p ? (pro ? 'heldPro' : 'heldOwner') : o.status === 'accepted' ? 'wait' : 'later';
  const when = tp ? [f.dateRange(tp.from, tp.to), o?.time].filter(Boolean).join(' · ') : '';
  const where = o?.where === 'owner' ? t('dash.dos.atOwner') : o ? t('dash.dos.atPro') : '';
  const statusKey = !o ? null : o.status === 'pending' ? 'pending' : o.status === 'invited' ? 'invited' : STEPS[cur.step - 1];
  // no order yet: the owner's request this chat is about
  const req = !o && conv.reqId != null ? (d.requests || []).find((r) => r.id === conv.reqId) : null;
  // a chat with a vet clinic: its visits live in lib/vet.js, not in market orders — show the nearest one
  const dm = mk.dms?.[conv.offerId];
  const visit = !o && !req && dm ? (() => {
    const mine = vet.cases.filter((c) => c.ownerId === dm.ownerId && c.clinicId === dm.pro?.id);
    const slot = (c) => new Date(c.booking?.slot || 0).getTime();
    return mine.filter((c) => ['booked', 'now'].includes(c.status)).sort((a, b) => slot(a) - slot(b))[0]
      || mine.filter((c) => ['new', 'est'].includes(c.status)).sort((a, b) => b.createdAt - a.createdAt)[0]
      || mine.filter((c) => c.status === 'closed').sort((a, b) => slot(b) - slot(a))[0] || null;
  })() : null;
  const visitWhen = visit?.booking?.slot ? new Intl.DateTimeFormat(locale, { weekday: 'short', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }).format(new Date(visit.booking.slot)) : '';

  return (
    <div className="dos">
      <div className="dos__who">
        {top.img ? <img className={top.round ? 'is-round' : ''} src={top.img} alt="" /> : <span className="dos__ph"><Icon name="paw-print" /></span>}
        <h3>{top.title}</h3>
        {top.sub && <p>{top.sub}</p>}
        {!pro && myPet && <span className="dos__pet"><img src={myPet.photos?.[0] || myPet.img} alt="" /> {myPet.name}</span>}
      </div>

      {tabs.length > 1 && (
        <div className="dos__tabs" role="tablist" aria-label={t('dash.dos.order')}>
          {tabs.map((x, i) => (
            <button key={x.o.id} type="button" role="tab" aria-selected={x === cur} onClick={() => setPick(i)}>{f.dateRange(x.o.from, x.o.to)}</button>
          ))}
        </div>
      )}

      {o ? (
        <>
          <section className="dos__box">
            <h4>{t('dash.dos.order')} <span className={`dos__st${cur.step < 3 ? ' is-warn' : ''}`}>{t('dash.dos.st.' + statusKey)}</span></h4>
            <b>{f.svcName(o.svc)}{o.pet && pro ? '' : ` · ${o.pet}`}</b>
            <ol className="dos__steps">
              {STEPS.map((s, i) => <li key={s} className={i < cur.step ? 'is-done' : i === cur.step ? 'is-cur' : ''}>{t('dash.dos.step.' + s)}</li>)}
            </ol>
          </section>
          <section className="dos__box dos__box--accent">
            <h4>{t('dash.dos.when')}</h4>
            <b>{when}</b>
            {where && <small>{where}</small>}
          </section>
          <section className="dos__box">
            <h4>{t('dash.dos.pay')}</h4>
            <div className="dos__kv"><span>{amount != null ? f.money2(amount) : '—'}</span><span className={`dos__st${['wait', 'refunded'].includes(payKey) ? ' is-warn' : payKey === 'later' ? ' is-muted' : ''}`}>{t('dash.dos.pay.' + payKey)}</span></div>
          </section>
        </>
      ) : visit ? (
        <section className="dos__box dos__box--accent">
          <h4>{t('dash.dos.visit')} <span className={`dos__st${visit.status === 'est' ? ' is-warn' : visit.status === 'closed' ? ' is-muted' : ''}`}>{t('vet.col.' + visit.status)}</span></h4>
          <b>{visit.pet?.name || visit.pet}</b>
          {visitWhen && <small>{visitWhen}</small>}
          {visit.text && <p>{visit.text}</p>}
        </section>
      ) : (
        <section className="dos__box dos__box--req">
          <h4>{req ? t('dash.dos.request') : t('dash.dos.order')}</h4>
          {req ? <><b>{f.svcName(req.svc)} · {req.pet}</b><small>{f.dateRange(req.from, req.to)}</small>{req.notes && <p>{req.notes}</p>}</>
            : tp ? <><b>{f.svcName(tp.svc)}{tp.pet ? ` · ${tp.pet}` : ''}</b><small>{f.dateRange(tp.from, tp.to)}</small></>
            : <small>{t('dash.dos.noOrder')}</small>}
        </section>
      )}

      {(extra.blocks || []).filter(Boolean).map((b, i) => (
        <section key={i} className="dos__box">
          <h4>{b.title}</h4>
          <span>{b.text}</span>
          {b.pct != null && <span className="dos__bar"><i style={{ width: `${b.pct}%` }} /></span>}
        </section>
      ))}

      {actions.length > 0 && (
        <section className="dos__box">
          <h4>{t('dash.dos.actions')}</h4>
          <div className="dos__acts">
            {actions.map((a) => <button key={a.label} type="button" onClick={a.onClick}><Icon name={a.icon} size="sm" /> {a.label}</button>)}
          </div>
        </section>
      )}

      {past.length > (running.length ? 0 : 1) && (
        <section className="dos__box">
          <h4>{t('dash.dos.past')}</h4>
          <ul className="dos__past">
            {past.slice(running.length ? 0 : 1, 6).map((x) => <li key={x.o.id}><Icon name="history" size="xs" /> <span>{f.svcName(x.o.svc)}</span> <small>{f.dateRange(x.o.from, x.o.to)}</small></li>)}
          </ul>
        </section>
      )}
    </div>
  );
}
