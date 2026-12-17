/* The side panel of a picked visit in the week schedule (salon, trainer): the pet's photo, when, ONE main
   action for the moment, three quick actions, what to watch out for (allergy / behaviour) in amber,
   the owner and the money, notes, the last visits; rare actions (edit, no-show, cancel) at the bottom. */
import { useEffect, useRef } from 'react';
import Icon from '../../components/Icon.jsx';
import { useFmt } from '../dashboard/shared.jsx';

/* "in 17 h" / "in 2 days" / "now" / "over" for a visit's start and end */
export function useWhenHint() {
  const { t } = useFmt();
  return (start, end) => {
    const now = Date.now();
    if (now >= start && now < end) return t('vp.now');
    if (now >= end) return t('vp.past');
    const m = Math.round((start - now) / 60e3);
    const span = m < 60 ? t('vp.u.m', { n: m }) : m < 36 * 60 ? t('vp.u.h', { n: Math.round(m / 60) }) : t('vp.u.d', { n: Math.round(m / 1440) });
    return t('vp.in', { t: span });
  };
}

/**
 * img, kind (small label above the name), title, sub, status { label, cls }, when, whenSub,
 * main (node: the main button), quick [{ icon, label, onClick | href }], alerts [{ title, text }],
 * owner { name, img, phone }, rows [{ icon, label, value }], progress (0–1), notes [{ title, text }],
 * history { title, items: [{ label, date }] }, extra (node), foot [{ icon, label, onClick, danger }], onClose
 */
export default function VisitPanel({ img, imgs, kind, title, sub, status, when, whenSub, main, mainHint, quick = [], alerts = [], owner, rows = [], progress, notes = [], history, extra, foot = [], onClose }) {
  const { t } = useFmt();
  const ref = useRef(null);
  // on a phone the panel sits under the week: bring the picked visit into view
  useEffect(() => { if (window.innerWidth < 1200) ref.current?.scrollIntoView({ behavior: 'smooth', block: 'start' }); }, []);
  return (
    <div className="vp" ref={ref} style={{ scrollMarginTop: '5rem' }}>
      <div className="vp__cover">
        {imgs?.length > 1
          ? <div className="vp__mosaic">{imgs.slice(0, 3).map((x, i) => <img key={i} src={x} alt="" />)}</div>
          : <img src={img} alt="" />}
        {status && <span className={`pill ${status.cls} vp__status`}>{status.label}</span>}
        {onClose && <button type="button" className="vp__x" aria-label={t('dash.close')} title={t('dash.close')} onClick={onClose}><Icon name="x" size="sm" /></button>}
      </div>
      <div className="vp__who">
        {kind && <small>{kind}</small>}
        <h3>{title}</h3>
        {sub && <p>{sub}</p>}
      </div>
      <div className="vp__body">
        <div className="vp__when">
          <span className="vp__when-ic"><Icon name="clock" /></span>
          <div><b>{when}</b>{whenSub && <small>{whenSub}</small>}</div>
        </div>
        {main && <div className="vp__main">{main}{mainHint && <p>{mainHint}</p>}</div>}
        {quick.length > 0 && (
          <div className="vp__quick" style={{ gridTemplateColumns: `repeat(${quick.length}, minmax(0, 1fr))` }}>
            {quick.map((q) => (q.href
              ? <a key={q.label} href={q.href}><Icon name={q.icon} />{q.label}</a>
              : <button key={q.label} type="button" onClick={q.onClick}><Icon name={q.icon} />{q.label}</button>))}
          </div>
        )}
        {alerts.filter((a) => a?.text).map((a) => (
          <div key={a.title} className="vp__alert"><Icon name="alert-triangle" size="sm" /><div><b>{a.title}</b>{a.text}</div></div>
        ))}
        <div className="vp__rows">
          {owner && (
            <div className="vp__row">
              <img src={owner.img} alt="" /><span>{owner.name}</span>
              {owner.phone && <a href={`tel:${owner.phone.replace(/\s/g, '')}`}>{owner.phone}</a>}
            </div>
          )}
          {rows.filter(Boolean).map((r, i) => (
            <div key={i} className={`vp__row${r.strong ? ' vp__row--strong' : ''}`}><Icon name={r.icon} size="sm" /><span>{r.label}</span>{r.value && <em>{r.value}</em>}</div>
          ))}
        </div>
        {progress != null && <div className="vp__bar"><i style={{ width: `${Math.round(Math.min(1, Math.max(0, progress)) * 100)}%` }} /></div>}
        {extra}
        {notes.filter((n) => n?.text).map((n) => (
          <div key={n.title} className="vp__note"><p className="vp__lbl">{n.title}</p><p>{n.text}</p></div>
        ))}
        {history?.items?.length > 0 && (
          <div className="vp__note">
            <p className="vp__lbl">{history.title}</p>
            <div className="vp__hist">{history.items.map((h, i) => <div key={i}><Icon name="history" size="xs" /><span>{h.label}</span><time>{h.date}</time></div>)}</div>
          </div>
        )}
        {foot.filter(Boolean).length > 0 && (
          <div className="vp__foot">
            {foot.filter(Boolean).map((b) => <button key={b.label} type="button" className={b.danger ? 'is-danger' : ''} onClick={b.onClick}><Icon name={b.icon} size="xs" /> {b.label}</button>)}
          </div>
        )}
      </div>
    </div>
  );
}
