/* Closing a visit: what was really done (the estimate's lines, unticked when not needed, + more), the total against
   the estimate / the online hold, the vet's conclusion for the owner and a follow-up reminder. */
import { useEffect, useRef, useState } from 'react';
import Icon from '../../components/Icon.jsx';
import Modal from '../../components/Modal.jsx';
import { useDash, useFmt } from '../dashboard/shared.jsx';

// follow-up visit: quick choices (days) + any number of days typed in ("come back in 3 days", "in 45 days")
const NEXT_QUICK = [3, 5, 7, 14, 30];
const NEXT_MAX = 365;
import { FEE, VISIT_FEE, clinicOf, closeVisit, noAccount, quickName, r2, rangeOf, totalOf } from '../../lib/vet.js';

export default function CloseModal({ c, onDone }) {
  const d = useDash();
  const f = useFmt();
  const { t } = f;
  const last = useRef(null);
  if (c) last.current = c;
  const x = last.current;
  const [lines, setLines] = useState([]);
  const [note, setNote] = useState('');
  const [next, setNext] = useState(null);
  const [own, setOwn] = useState({ name: '', price: '' });
  const [customNext, setCustomNext] = useState(false); // "Other": the days typed in
  const nextRef = useRef(null);
  useEffect(() => {
    if (!c) return;
    setLines(c.estimate.lines.map((l) => ({ name: l.name, price: l.price, on: !l.maybe, from: true })));
    setNote(''); setNext(null); setOwn({ name: '', price: '' }); setCustomNext(false);
  }, [c?.id]); // eslint-disable-line react-hooks/exhaustive-deps
  if (!x) return null;

  const quick = clinicOf(d.me.id).quick.map((q) => ({ name: quickName(t, q), price: q.price })).filter((q) => !lines.some((l) => l.name === q.name));
  const used = lines.filter((l) => l.on);
  const total = totalOf(used);
  const online = x.booking?.pay === 'online';
  const reserve = x.booking?.reserve || 0;
  const { lo, hi } = rangeOf(x.estimate.lines);

  function done() {
    closeVisit(x.id, { lines: used, note, next });
    d.toast(t('vet.toast.closed', { name: x.owner?.name || '' }));
    onDone();
  }
  const add = (name, price) => setLines((ls) => [...ls, { name, price: Number(price), on: true }]);

  return (
    <Modal open={!!c} onClose={onDone} labelledBy="vtCloseT" panelClass="vt-close">
      <div className="dash-modal__head">
        <div className="vt-who">
          <img src={x.pet.img} alt="" />
          <div><h2 id="vtCloseT">{t('vet.cl.title', { pet: x.pet.name })}</h2><span>{[x.owner?.name, x.pet.breed].filter(Boolean).join(' · ')}</span></div>
        </div>
        <button type="button" className="icon-btn icon-btn--plain" data-close aria-label={t('dash.close')}><Icon name="x" /></button>
      </div>
      <div className="dash-modal__body vt-stack">
        <div className="vt-row vt-row--between">
          <p className="dash-label">{t(c?.estimate?.lines?.length ? 'vet.cl.done' : 'vet.cl.doneEmpty')}</p>
          <span className="pill pill--muted"><Icon name={online ? 'credit-card' : 'store'} size="xs" /> {online ? t('vet.b.reserve', { amount: f.money(reserve) }) : t('vet.pay.clinic')}</span>
        </div>
        <div className="vt-bill">
          {lines.map((l, i) => (
            <button key={i} type="button" className={`vt-bill__l${l.on ? ' is-on' : ''}`} aria-pressed={l.on} onClick={() => setLines((ls) => ls.map((y, k) => (k === i ? { ...y, on: !y.on } : y)))}>
              <span className="vt-cb"><Icon name="check" size="xs" /></span>
              <span>{l.name}{l.from && <em> · {t('vet.cl.fromEst')}</em>}</span><b>{f.money(l.price)}</b>
            </button>
          ))}
        </div>
        <div className="vt-row">{quick.map((q) => <button key={q.name} type="button" className="chip chip--sm" onClick={() => add(q.name, q.price)}>+ {q.name} {f.money(q.price)}</button>)}</div>
        <div className="vt-own">
          <input value={own.name} onChange={(e) => setOwn({ ...own, name: e.target.value })} placeholder={t('vet.e.ownName')} />
          <input value={own.price} inputMode="decimal" onChange={(e) => setOwn({ ...own, price: e.target.value.replace(/[^\d.,]/g, '').replace(',', '.') })} placeholder="€" />
          <button type="button" className="btn btn--soft btn--xs" disabled={!own.name.trim() || !(Number(own.price) > 0)} onClick={() => { add(own.name.trim(), own.price); setOwn({ name: '', price: '' }); }}><Icon name="plus" size="xs" /> {t('vet.e.add')}</button>
        </div>
        <div className="vt-cmp">
          {x.estimate.lines.length > 0 ? <div><small>{t('vet.cl.was')}</small><b>{hi > lo ? `${f.money(lo)}–${f.money(hi)}` : f.money(lo)}</b></div>
            : <div><small>{t('vet.fu.badge')}</small><b>—</b></div>}
          <div className="is-hl"><small>{t('vet.cl.total')}</small><b>{f.money(total)}</b></div>
          {online ? (total <= reserve
            ? <div><small>{t('vet.cl.back')}</small><b>{f.money(r2(reserve - total))}</b></div>
            : <div className="is-warn"><small>{t('vet.cl.extra')}</small><b>{f.money(r2(total - reserve))}</b></div>)
            : <div><small>{t('vet.cl.fee')}</small><b>{f.money(VISIT_FEE)}</b></div>}
        </div>
        <p className={`vt-note vt-note--box${online && total > reserve ? ' is-warn' : ''}`}><Icon name="info" size="sm" />
          <span>{online
            ? (total <= reserve ? t('vet.cl.nOnline', { total: f.money2(total), fee: f.money2(total * FEE()), you: f.money2(total - total * FEE()) }) : t('vet.cl.nExtra', { amount: f.money2(total - reserve) }))
            : t(c && noAccount(c) ? 'vet.cl.nManual' : 'vet.cl.nClinic', { total: f.money2(total), fee: f.money2(VISIT_FEE) })}</span></p>
        <label className="vt-field"><span>{t('vet.cl.note')}</span>
          <textarea className="vt-area" rows={3} value={note} onChange={(e) => setNote(e.target.value)} placeholder={t('vet.cl.notePh')} /></label>
        <div>
          <p className="dash-label">{t('vet.cl.next')}</p>
          <div className="vt-row">
            {[null, ...NEXT_QUICK].map((n) => <button key={String(n)} type="button" className="chip chip--sm" aria-pressed={!customNext && next === n} onClick={() => { setCustomNext(false); setNext(n); }}>{n ? t('vet.cl.inDays', { n }) : t('vet.cl.noNext')}</button>)}
            <button type="button" className="chip chip--sm" aria-pressed={customNext} onClick={() => { setCustomNext(true); if (!next || NEXT_QUICK.includes(next)) setNext(null); setTimeout(() => nextRef.current?.focus(), 50); }}>
              <Icon name="pencil" size="xs" /> {t('vet.cl.custom')}
            </button>
          </div>
          {customNext && (
            <label className="vt-fu">
              <span>{t('vet.cl.inPre')}</span>
              <input ref={nextRef} className="vt-inp" type="number" inputMode="numeric" min="1" max={NEXT_MAX} value={next ?? ''} aria-label={t('vet.cl.daysAria')}
                onChange={(e) => { const n = Math.round(Number(e.target.value)); setNext(e.target.value === '' || !(n >= 1) ? null : Math.min(NEXT_MAX, n)); }} />
              <span>{t('vet.cl.daysWord')}</span>
            </label>
          )}
          {next > 0 && <p className="muted vt-fu__date"><Icon name="calendar-check" size="xs" /> {t('vet.cl.onDate', { date: new Intl.DateTimeFormat(f.locale, { weekday: 'short', day: 'numeric', month: 'long' }).format(new Date(Date.now() + next * 864e5)) })}</p>}
        </div>
      </div>
      <div className="dash-modal__foot">
        <button type="button" className="btn btn--line btn--sm" data-close>{t('vet.cancel')}</button>
        <button type="button" className="btn btn--primary btn--sm" disabled={!used.length} onClick={done}><Icon name="check-check" size="sm" /> {t('vet.cl.go')}</button>
      </div>
    </Modal>
  );
}
