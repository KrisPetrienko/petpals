/* Price list as a salon menu (mockup groomer_prices_1.html #4, chosen 2026-12-09): the left card shows the list the way owners
   read it — groups Care / Hygiene / Extra, dotted leaders, a price column per pet size; clicking a row opens it in the editor on
   the right (show to owners, name, duration, price per size, group, remove). A service still on an active appointment can't be
   removed — switch it off instead. Standard services that were removed can be put back with one click. */
import { useEffect, useMemo, useRef, useState } from 'react';
import Icon from '../../../components/Icon.jsx';
import { curSymbol, eurTo, priceIn } from '../../../lib/utils.js';
import { useDash, useFmt } from '../../dashboard/shared.jsx';
import { GROUPS, STD_GROUP, SIZES, groupOf, initialPrices } from '../data.js';

const clone = (x) => JSON.parse(JSON.stringify(x));
/* Every price cell keeps the amount exactly as typed + the currency it was typed in (curs[size]) */
const withOrigin = (list, listCur) => Object.fromEntries(Object.entries(list).map(([k, v]) => [k, {
  ...v, curs: Object.fromEntries(SIZES.map((sz) => [sz, v.curs?.[sz] || listCur || 'EUR'])),
}]));

const STANDARD = ['fullGroom', 'haircut', 'bath', 'deshed', 'nails', 'ears', 'teeth', 'spa'];
const ICON = { fullGroom: 'sparkles', haircut: 'scissors', bath: 'shower-head', deshed: 'brush', nails: 'paw-print', ears: 'ear', teeth: 'smile', spa: 'flower-2' };
const MINUTES = [10, 15, 30, 45, 60, 90, 120];

export default function Prices() {
  const { t, currency: cur } = useFmt();
  const d = useDash();
  // Typed in the bar currency; in another currency shown converted from the typed original, back in its own currency = exactly as typed
  const saved = useMemo(() => withOrigin(clone(d.priceList), d.priceCur), [d.priceList, d.priceCur]);
  const [p, setP] = useState(saved);
  const [err, setErr] = useState(false);
  const [sel, setSel] = useState(() => Object.keys(saved)[0] || null);
  const [ownMin, setOwnMin] = useState(false); // typing in the own-minutes field: keep showing the number even when it hits a preset
  const [fresh, setFresh] = useState(null); // a service just added: the editor's name field gets the focus
  const edRef = useRef(null);
  useEffect(() => { if (sel && !p[sel]) setSel(Object.keys(p)[0] || null); }, [p, sel]);
  useEffect(() => {
    if (!fresh) return;
    const el = edRef.current?.querySelector('.grm-ed__name');
    if (window.matchMedia('(max-width: 1180px)').matches) edRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    el?.focus(); el?.select(); setFresh(null);
  }, [fresh]);

  const set = (k, patch) => { setP((x) => ({ ...x, [k]: { ...x[k], ...patch } })); setErr(false); };
  const dirty = JSON.stringify(p) !== JSON.stringify(saved);
  const stdName = (k) => (STANDARD.includes(k) ? t('gr.svc.' + k) : t('gr.pr.newName'));
  const label = (k) => p[k].name?.trim() || stdName(k);
  const used = (k) => d.appts.some((a) => a.services.includes(k) && !['paid', 'noShow'].includes(a.status));
  const dur = (m) => {
    const n = Number(m) || 0;
    if (n < 60) return t('gr.min', { n });
    return n % 60 ? t('gr.dur.hm', { h: Math.floor(n / 60), m: n % 60 }) : t('gr.dur.h', { h: n / 60 });
  };
  const shown = (k, s) => { const v = priceIn(p[k].price[s], p[k].curs[s], cur); return v === '' ? '—' : v; };

  function pick(k) {
    setSel(k);
    if (window.matchMedia('(max-width: 1180px)').matches) edRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }
  function addService() {
    const key = 'custom' + Date.now().toString(36);
    setP((x) => ({ ...x, [key]: { on: true, min: 30, group: 'extra', price: { S: eurTo(20, cur), M: eurTo(25, cur), L: eurTo(30, cur), XL: eurTo(40, cur) }, curs: { S: cur, M: cur, L: cur, XL: cur }, name: t('gr.pr.newName') } }));
    setSel(key); setFresh(key); setErr(false);
  }
  function restore(k) {
    const base = initialPrices()[k];
    setP((x) => ({ ...x, [k]: { on: true, min: base.min, price: Object.fromEntries(SIZES.map((s) => [s, eurTo(base.price[s], cur)])), curs: Object.fromEntries(SIZES.map((s) => [s, cur])) } }));
    setSel(k); setErr(false);
  }
  function removeService(k) { setP((x) => { const n = { ...x }; delete n[k]; return n; }); }

  function onSubmit(e) {
    e.preventDefault();
    if (!Object.values(p).some((v) => v.on)) { setErr(true); return; }
    const clean = Object.fromEntries(Object.entries(p).map(([k, v]) => [k, {
      ...(v.name?.trim() ? { name: v.name.trim() } : STANDARD.includes(k) ? {} : { name: t('gr.pr.newName') }),
      ...(v.group && v.group !== STD_GROUP[k] ? { group: v.group } : {}),
      on: v.on, min: Math.max(5, Number(v.min) || 5),
      price: Object.fromEntries(SIZES.map((s) => [s, Math.max(0, Number(v.price[s]) || 0)])),
      curs: { ...v.curs },
    }]));
    d.savePrices(clean);
    setP(clone(clean));
  }

  const keys = Object.keys(p);
  const removed = STANDARD.filter((k) => !p[k]);
  const sym = curSymbol(cur);
  const k = sel && p[sel] ? sel : null;
  const v = k ? p[k] : null;

  return (
    <section className="dash-view">
      <div className="dash-head">
        <div><h1 className="dash-h1">{t('gr.nav.prices')}</h1><p className="dash-lead">{t('gr.pr.leadMenu')}</p></div>
        <button type="button" className="btn btn--primary btn--lg" onClick={addService}><Icon name="plus" size="sm" /> {t('gr.pr.add')}</button>
      </div>

      <form className="grm" noValidate onSubmit={onSubmit}>
        <div className="grm__left">
          <div className="card card--line grm-menu">
            <div className="grm-menu__head">
              <div><h2>{d.pro.salon}</h2><p className="muted">{t('gr.pr.menuSub', { cur: sym })}</p></div>
              <span className="muted grm-menu__sizes">{SIZES.map((s) => t('gr.size.' + s)).join(' · ')}</span>
            </div>
            <div className="grm-cols" aria-hidden="true"><span>{t('gr.pr.service')}</span>{SIZES.map((s) => <span key={s}>{s}</span>)}</div>
            {GROUPS.map((g) => {
              const ks = keys.filter((x) => groupOf(x, p[x]) === g);
              if (!ks.length) return null;
              return (
                <div key={g} className="grm-grp">
                  <h3 className="grm-grp__title">{t('gr.pr.grp.' + g)}</h3>
                  {ks.map((x) => (
                    <button key={x} type="button" className={`grm-row${p[x].on ? '' : ' is-off'}${x === k ? ' is-sel' : ''}`} aria-pressed={x === k} onClick={() => pick(x)}>
                      <span className="grm-row__t">
                        <b>{label(x)}</b>
                        {!p[x].on && <span className="grm-tag">{t('gr.pr.hidden')}</span>}
                        <i aria-hidden="true" />
                        <small>{dur(p[x].min)}</small>
                      </span>
                      {SIZES.map((s) => <span key={s} className="grm-row__p" aria-label={`${s}: ${shown(x, s)} ${sym}`}>{shown(x, s)}</span>)}
                    </button>
                  ))}
                </div>
              );
            })}
            <div className="grm-add">
              <button type="button" className="btn btn--line btn--sm" onClick={addService}><Icon name="plus" size="sm" /> {t('gr.pr.custom')}</button>
              {removed.map((x) => (
                <button key={x} type="button" className="btn btn--line btn--sm" title={t('gr.pr.restore')} onClick={() => restore(x)}>
                  <Icon name={ICON[x]} size="sm" /> {t('gr.svc.' + x)}
                </button>
              ))}
            </div>
          </div>

          {err && <p className="hint is-shown" style={{ marginTop: '.75rem' }}><Icon name="alert-circle" size="xs" /> {t('gr.pr.needOne')}</p>}
          <div className={`grm-save${dirty ? ' is-dirty' : ''}`}>
            <p><span className="grm-save__dot" />{dirty ? t('gr.pr.dirty') : t('gr.pr.nameHint')}</p>
            <button type="button" className="btn btn--line btn--sm" disabled={!dirty} onClick={() => { setP(saved); setErr(false); }}>{t('dash.cancel')}</button>
            <button type="submit" className="btn btn--primary btn--sm" disabled={!dirty}><Icon name="check" size="sm" /> {t('gr.pr.save')}</button>
          </div>
        </div>

        <aside className="card card--line grm-ed" ref={edRef} aria-live="polite">
          {!v ? (
            <div className="grm-ed__empty"><Icon name="receipt" /><p>{t('gr.pr.pick')}</p></div>
          ) : (<>
            <div className={`grm-ed__head${v.on ? '' : ' is-off'}`}>
              <span className="grm-ic"><Icon name={ICON[k] || 'tags'} /></span>
              {/* Empty = the standard name, translated automatically; anything typed is the salon's own name */}
              <input type="text" className="grm-ed__name" value={v.name || ''} placeholder={stdName(k)} maxLength={40}
                aria-label={t('gr.pr.service')} onChange={(e) => set(k, { name: e.target.value })} />
            </div>

            <div className="grm-ed__on">
              <span><b>{t('gr.pr.show')}</b><small className="muted">{v.on ? t('gr.pr.shownHint') : t('gr.pr.hiddenHint')}</small></span>
              <button type="button" className="dash-switch" role="switch" aria-checked={v.on} aria-label={t('gr.pr.show')} onClick={() => set(k, { on: !v.on })} />
            </div>

            <div className="grm-fld">
              <span className="grm-fld__l">{t('gr.pr.duration')}</span>
              <div className="grm-chips">
                {MINUTES.map((m) => (
                  <button key={m} type="button" className={`grm-chip${Number(v.min) === m ? ' is-on' : ''}`} aria-pressed={Number(v.min) === m} onClick={() => set(k, { min: m })}>{dur(m)}</button>
                ))}
                <label className={`grm-chip grm-chip--own${MINUTES.includes(Number(v.min)) ? '' : ' is-on'}`}>
                  <input type="number" min="5" step="5" placeholder="…" value={ownMin || !MINUTES.includes(Number(v.min)) ? v.min : ""} onFocus={() => setOwnMin(true)} onBlur={() => setOwnMin(false)} aria-label={t('gr.pr.time')} onChange={(e) => set(k, { min: e.target.value })} />
                  <span>{t('gr.pr.minShort')}</span>
                </label>
              </div>
            </div>

            <div className="grm-fld">
              <span className="grm-fld__l">{t('gr.pr.bySize')}</span>
              <div className="grm-sz">
                {SIZES.map((s) => (
                  <label key={s} className="grm-money" title={t('gr.size.' + s)}>
                    <em>{s}</em>
                    <input type="number" min="0" step="any" value={priceIn(v.price[s], v.curs[s], cur)} aria-label={`${label(k)} · ${t('gr.size.' + s)}`}
                      onChange={(e) => set(k, { price: { ...v.price, [s]: e.target.value === '' ? '' : Number(e.target.value) }, curs: { ...v.curs, [s]: cur } })} />
                    <span>{sym}</span>
                  </label>
                ))}
              </div>
              <p className="muted grm-fld__hint">{SIZES.map((s) => t('gr.size.' + s)).join(' · ')}</p>
            </div>

            <div className="grm-fld">
              <span className="grm-fld__l">{t('gr.pr.group')}</span>
              <div className="gr-seg">
                {GROUPS.map((g) => (
                  <button key={g} type="button" aria-pressed={groupOf(k, v) === g} onClick={() => set(k, { group: g })}>{t('gr.pr.grp.' + g)}</button>
                ))}
              </div>
            </div>

            <div className="grm-ed__foot">
              {used(k)
                ? <span className="grm-lock"><Icon name="lock" size="xs" /> {t('gr.pr.inUse')}</span>
                : <button type="button" className="btn btn--line btn--sm grm-del" onClick={() => removeService(k)}><Icon name="trash-2" size="sm" /> {t('gr.pr.remove')}</button>}
            </div>
          </>)}
        </aside>
      </form>
    </section>
  );
}
