/* Reviews: rating summary + distribution, list with public replies. */
import { useState } from 'react';
import Icon from '../../../components/Icon.jsx';
import { useDash, useFmt } from '../../dashboard/shared.jsx';
import { StarsRow, ownerOf } from '../shared.jsx';
import { paymentOf } from '../../../lib/payments.js';
import { market } from '../../../lib/market.js';
import { ownerReviewOf, ownerReviews } from '../../../lib/reviews.js';

export default function Reviews() {
  const f = useFmt();
  const d = useDash();
  const { t } = f;
  const [svc, setSvc] = useState('all');
  const split = d.ratingSplit || [0, 0, 0, 0, 0];
  const total = split.reduce((a, b) => a + b, 0);
  const list = d.reviews.filter((r) => svc === 'all' || r.svc === svc);
  const filters = d.reviewFilters || ['walking', 'sitting', 'boarding'];

  return (
    <section className="dash-view">
      <h1 className="dash-h1">{t('pro.nav.reviews')}</h1>
      <p className="dash-lead">{t('pro.rev.lead')}</p>

      <div className="card card--line pro-panel pro-rating-sum" style={{ marginBottom: '1.25rem' }}>
        <div className="pro-rating-big"><b>{d.pro.rating ?? '—'}</b><StarsRow /><p className="muted" style={{ fontSize: '.8rem', marginTop: '.3rem' }}>{t('pro.rev.based', { n: total })}</p></div>
        <div className="pro-dist">
          {split.map((n, i) => (
            <div key={i}><b>{5 - i}★</b><span><i style={{ width: `${total ? Math.round((n / total) * 100) : 0}%` }} /></span><small>{n}</small></div>
          ))}
        </div>
      </div>

      <RateClients />

      <div className="dash-chips" style={{ marginBottom: '1rem' }}>
        {['all', ...filters].map((v) => (
          <button key={v} type="button" className="chip" aria-pressed={svc === v} onClick={() => setSvc(v)}>{v === 'all' ? t('jobs.all') : (d.reviewLabel ? d.reviewLabel(v) : f.svcName(v))}</button>
        ))}
      </div>
      <div className="pro-reviews" style={{ maxWidth: '52rem' }}>
        {list.map((r) => <ReviewCard key={r.id} r={r} />)}
      </div>
    </section>
  );
}

/* Reviews go both ways: after a paid job I rate the owner (stars + a few words). Other providers see it on the owner's
   profile, the owner gets a notification. Jobs to rate: my offers whose payment was captured (paid by the owner),
   with an owner account, not rated yet. */
function RateClients() {
  const f = useFmt();
  const d = useDash();
  const { t } = f;
  const [draft, setDraft] = useState({}); // offerId → { rating, text }
  const todo = d.myOffers
    .map((x) => ({ x, p: paymentOf(d.mk, x.id) }))
    .filter(({ x, p }) => p?.status === 'captured' && p.ownerId && !p.cancelledAt && !ownerReviewOf(d.mk, x.id))
    .sort((a, b) => (b.p.capturedAt || 0) - (a.p.capturedAt || 0));
  if (!todo.length) return null;
  const set = (id, patch) => setDraft((s) => ({ ...s, [id]: { ...(s[id] || {}), ...patch } }));
  function send({ x, p }) {
    const v = draft[x.id] || {};
    if (!v.rating) return;
    ownerReviews.add(p, d.me, { rating: v.rating, text: v.text });
    market.post(x.id, 'pro', t('cab.orv.msg', { n: v.rating }));
    d.toast(t('cab.orv.sent', { name: x.owner }));
  }
  return (
    <section className="card card--line pro-panel orv" style={{ marginBottom: '1.25rem' }}>
      <h2 className="dash-h2"><Icon name="star" size="sm" /> {t('cab.orv.title')} <span className="muted">· {todo.length}</span></h2>
      <p className="muted orv__lead">{t('cab.orv.lead')}</p>
      <div className="orv__list">
        {todo.slice(0, 5).map(({ x, p }) => {
          const v = draft[x.id] || {};
          return (
            <div key={x.id} className="orv__item">
              <div className="orv__who">
                <img src={x.ownerImg} alt="" />
                <div><b>{x.owner}</b><small>{f.svcName(x.svc)} · {x.pet} · {f.dateRange(x.from, x.to)}</small></div>
              </div>
              <div className="orv__stars" role="radiogroup" aria-label={t('cab.orv.title')}>
                {[1, 2, 3, 4, 5].map((n) => (
                  <button key={n} type="button" role="radio" aria-checked={v.rating === n} aria-label={t('dash.rev.stars', { n })}
                    className={n <= (v.rating || 0) ? 'is-on' : ''} onClick={() => set(x.id, { rating: n })}>★</button>
                ))}
              </div>
              <input className="orv__text" maxLength={200} placeholder={t('cab.orv.ph')} value={v.text || ''} onChange={(e) => set(x.id, { text: e.target.value })} aria-label={t('cab.orv.ph')} />
              <button type="button" className="btn btn--primary btn--xs" disabled={!v.rating} onClick={() => send({ x, p })}><Icon name="send" size="xs" /> {t('cab.orv.send')}</button>
            </div>
          );
        })}
      </div>
    </section>
  );
}

export function ReviewCard({ r, compact }) {
  const f = useFmt();
  const d = useDash();
  const { t } = f;
  const [editing, setEditing] = useState(false);
  const [text, setText] = useState(r.reply || '');
  const owner = r.ownerName ? { name: r.ownerName, img: r.ownerImg } : ownerOf(r.owner);

  return (
    <article className="pro-review">
      <div className="dash-row" style={{ margin: 0 }}>
        <StarsRow n={r.rating} />
        <small className="muted">{f.shortDate(r.date)}</small>
      </div>
      <q title={compact ? r.text : undefined}>{r.text}</q>
      <div className="pro-review__who"><img src={owner.img} alt="" /><b>{owner.name}</b><span>· {(d.reviewLabel && d.reviewLabel(r.svc)) || f.svcName(r.svc)}</span></div>
      {!compact && r.reply && !editing && (
        <div className="pro-reply"><b>{t('pro.rev.yourReply')}</b>{r.reply}
          {/* who sees it: everyone on my profile; the author also gets a notification (if they have an account) */}
          {r.live && <small className="pro-reply__who"><Icon name="eye" size="xs" /> {t(r.ownerId ? 'cab.rev.seen' : 'cab.rev.seenPublic')}</small>}
        </div>
      )}
      {!compact && editing && (
        <form onSubmit={(e) => { e.preventDefault(); if (!text.trim()) return; d.replyReview(r.id, text.trim()); setEditing(false); }}>
          <div className="field field--top"><Icon name="reply" /><div className="field__body">
            <label htmlFor={'rp' + r.id}>{t('pro.rev.yourReply')}</label>
            <textarea id={'rp' + r.id} rows="2" placeholder={t('pro.rev.replyPh')} value={text} onChange={(e) => setText(e.target.value)} autoFocus />
          </div></div>
          {r.live && <p className="muted pro-reply__hint"><Icon name="eye" size="xs" /> {t(r.ownerId ? 'cab.rev.hint' : 'cab.rev.hintPublic')}</p>}
          <div style={{ display: 'flex', gap: '.4rem', justifyContent: 'flex-end', marginTop: '.5rem' }}>
            <button type="button" className="btn btn--line btn--xs" onClick={() => { setEditing(false); setText(r.reply || ''); }}>{t('dash.cancel')}</button>
            <button type="submit" className="btn btn--primary btn--xs" disabled={!text.trim()}><Icon name="send" size="xs" /> {t('pro.rev.publish')}</button>
          </div>
        </form>
      )}
      {!compact && !editing && (
        <div>
          <button type="button" className="btn btn--soft btn--xs" onClick={() => setEditing(true)}>
            <Icon name={r.reply ? 'pencil' : 'reply'} size="xs" /> {t(r.reply ? 'pro.rev.edit' : 'pro.rev.reply')}
          </button>
        </div>
      )}
    </article>
  );
}

/* «Последние отзывы» at the bottom of «Сегодня» (groomer, trainer): the rating big on the left (score, stars, how many),
   the three newest reviews as cards on the right — the text up to three lines, who wrote it and for what,
   «Без ответа» when I have not answered yet (a click opens «Отзывы» to answer). */
export function LatestReviews() {
  const f = useFmt();
  const d = useDash();
  const { t } = f;
  const list = d.reviews.slice(0, 3);
  if (!list.length) return null;
  const score = d.pro.rating != null ? Number(d.pro.rating) : list.reduce((s, r) => s + r.rating, 0) / list.length;
  const n = d.pro.reviews || d.reviews.length;
  return (
    <section className="card card--line pro-panel lrev" style={{ marginTop: '1.25rem' }}>
      <div className="lrev__sum">
        <h2 className="dash-h2">{t('pro.rev.latest')}</h2>
        <div className="lrev__score">
          <b>{score.toLocaleString(f.locale, { minimumFractionDigits: 1, maximumFractionDigits: 1 })}</b>
          <div><StarsRow n={Math.round(score)} /><small>{t('pro.rev.based', { n })}</small></div>
        </div>
        <button type="button" className="btn btn--soft btn--sm" onClick={() => d.go('reviews')}>{t('pro.rev.all', { n })} <Icon name="arrow-right" size="xs" /></button>
      </div>
      <div className="lrev__list">
        {list.map((r) => {
          const owner = r.ownerName ? { name: r.ownerName, img: r.ownerImg } : ownerOf(r.owner);
          return (
            <button key={r.id} type="button" className="lrev__card" onClick={() => d.go('reviews')} title={r.text}>
              <span className="lrev__top"><StarsRow n={r.rating} /><small>{f.shortDate(r.date)}</small></span>
              <q>{r.text}</q>
              <span className="lrev__who">
                <img src={owner.img} alt="" />
                <span><b>{owner.name}</b><small>{(d.reviewLabel && d.reviewLabel(r.svc)) || f.svcName(r.svc)}</small></span>
                {!r.reply && <em className="lrev__noreply">{t('pro.rev.noReply')}</em>}
              </span>
            </button>
          );
        })}
      </div>
    </section>
  );
}
