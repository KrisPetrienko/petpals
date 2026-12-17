/* Courses & prices as a shop window (mockup trainer_courses_1.html #1, chosen 2026-12-09): one card per course —
   on/off, editable name, format tag, course price + price per session, a bar per session, steppers for sessions / length,
   format switch (+ group size with taken / free seats), the dogs on the course; filter chips; a dashed "add" card.
   A course with students or booked sessions can't be removed — switch it off instead. */
import { useEffect, useMemo, useRef, useState } from 'react';
import Icon from '../../../components/Icon.jsx';
import { curSymbol, eurTo, moneyAs, priceIn } from '../../../lib/utils.js';
import { useDash, useFmt } from '../../dashboard/shared.jsx';
import { courseFor } from '../shared.jsx';

const clone = (x) => JSON.parse(JSON.stringify(x));
const STANDARD = ['puppy', 'obedience', 'leash', 'reactivity', 'tricks'];
const ICON = { puppy: 'baby', obedience: 'graduation-cap', leash: 'footprints', reactivity: 'heart-pulse', tricks: 'party-popper' };
const LIM = { sessions: [1, 30, 1], min: [15, 180, 15], capacity: [2, 20, 1] };
const FILTERS = ['all', 'private', 'group', 'off'];
/* Every course price keeps the amount exactly as typed + the currency it was typed in */
const withOrigin = (list, listCur) => Object.fromEntries(Object.entries(list).map(([k, v]) => [k, { ...v, cur: v.cur || listCur || 'EUR' }]));

export default function Programs() {
  const f = useFmt();
  const d = useDash();
  const { t } = f;
  // Course prices are typed in the currency picked in the top bar — exactly what the trainer wants to receive
  const cur = f.currency;
  // in another currency shown converted from the typed original; back in its own currency = exactly as typed
  const saved = useMemo(() => withOrigin(clone(d.programList), d.priceCur), [d.programList, d.priceCur]);
  const [p, setP] = useState(saved);
  const [err, setErr] = useState(false);
  const [filter, setFilter] = useState('all');
  const [fresh, setFresh] = useState(null); // the course just added: its card scrolls into view, the name gets the focus
  const gridRef = useRef(null);
  useEffect(() => {
    if (!fresh) return;
    const card = gridRef.current?.querySelector(`[data-key="${fresh}"]`);
    card?.scrollIntoView({ behavior: 'smooth', block: 'center' });
    card?.querySelector('.trc-name')?.select();
    setFresh(null);
  }, [fresh]);

  const shown = (v) => priceIn(v.price, v.cur, cur);
  const set = (k, patch) => { setP((x) => ({ ...x, [k]: { ...x[k], ...patch } })); setErr(false); };
  const bump = (k, field, dir) => {
    const [lo, hi, step] = LIM[field];
    set(k, { [field]: Math.max(lo, Math.min(hi, (Number(p[k][field]) || lo) + dir * step)) });
  };
  const dirty = JSON.stringify(p) !== JSON.stringify(saved);
  const stdName = (k) => (STANDARD.includes(k) ? t('tr.prog.' + k) : t('tr.pr.newName'));
  const label = (k) => p[k].name?.trim() || stdName(k);
  const dogsOn = (k) => Object.values(d.activeStudents).filter((s) => courseFor(d, s, k));
  const locked = (k) => dogsOn(k).length > 0 || d.sessions.some((s) => s.program === k);
  const isGroup = (k) => p[k].kind === 'group';
  const perSession = (v) => moneyAs(f.locale, (Number(shown(v)) || 0) / Math.max(1, Number(v.sessions) || 1), cur);
  const dur = (m) => {
    const n = Number(m) || 0;
    if (n < 60) return t('tr.pr.minN', { n });
    return n % 60 ? t('tr.pr.hmN', { h: Math.floor(n / 60), m: n % 60 }) : t('tr.pr.hN', { h: n / 60 });
  };

  function addCourse() {
    const key = 'custom' + Date.now().toString(36);
    setP((x) => ({ ...x, [key]: { on: true, kind: 'private', sessions: 4, min: 60, price: eurTo(160, cur), cur, capacity: 1, name: t('tr.pr.newName') } }));
    setFilter('all'); setFresh(key); setErr(false);
  }
  function setKind(k, kind) { set(k, { kind, capacity: kind === 'group' ? Math.max(2, Number(p[k].capacity) > 1 ? Number(p[k].capacity) : 6) : 1 }); }
  function remove(k) { setP((x) => { const n = { ...x }; delete n[k]; return n; }); }

  function onSubmit(e) {
    e.preventDefault();
    if (!Object.values(p).some((v) => v.on)) { setErr(true); return; }
    const clean = Object.fromEntries(Object.entries(p).map(([k, v]) => {
      const name = v.name?.trim() || (STANDARD.includes(k) ? undefined : t('tr.pr.newName'));
      return [k, {
        ...(name ? { name } : {}), on: v.on, kind: v.kind,
        sessions: Math.max(1, Number(v.sessions) || 1), min: Math.max(15, Number(v.min) || 15),
        price: Math.max(0, Number(v.price) || 0), cur: v.cur, capacity: v.kind === 'group' ? Math.max(2, Number(v.capacity) || 2) : 1,
      }];
    }));
    d.savePrograms(clean);
    setP(clone(clean));
  }

  const keys = Object.keys(p);
  const count = {
    all: keys.length,
    private: keys.filter((k) => p[k].on && !isGroup(k)).length,
    group: keys.filter((k) => p[k].on && isGroup(k)).length,
    off: keys.filter((k) => !p[k].on).length,
  };
  const visible = keys.filter((k) => filter === 'all' || (filter === 'off' ? !p[k].on : p[k].on && p[k].kind === filter));
  const sym = curSymbol(cur);

  const stepper = (k, field, text) => (
    <span className="trc-step">
      <button type="button" aria-label={`${t('tr.pr.' + field)} −`} disabled={Number(p[k][field]) <= LIM[field][0]} onClick={() => bump(k, field, -1)}><Icon name="minus" size="xs" /></button>
      <b>{field === 'min' && <Icon name="clock" size="xs" />}{text}</b>
      <button type="button" aria-label={`${t('tr.pr.' + field)} +`} disabled={Number(p[k][field]) >= LIM[field][1]} onClick={() => bump(k, field, 1)}><Icon name="plus" size="xs" /></button>
    </span>
  );

  return (
    <section className="dash-view">
      <div className="dash-head">
        <div><h1 className="dash-h1">{t('tr.nav.programs')}</h1><p className="dash-lead">{t('tr.pr.leadShop')}</p></div>
        <button type="button" className="btn btn--primary btn--lg" onClick={addCourse}><Icon name="plus" size="sm" /> {t('tr.pr.add')}</button>
      </div>

      <form noValidate onSubmit={onSubmit}>
        <div className="trc-bar" role="group" aria-label={t('tr.pr.filter')}>
          {FILTERS.map((x) => (
            <button key={x} type="button" className={`trc-chip${filter === x ? ' is-on' : ''}`} aria-pressed={filter === x} onClick={() => setFilter(x)}>
              {t('tr.pr.f.' + x)} <em>{count[x]}</em>
            </button>
          ))}
        </div>

        <div className="trc-grid" ref={gridRef}>
          {visible.map((k) => {
            const v = p[k];
            const g = isGroup(k);
            const dogs = dogsOn(k);
            const n = Math.max(1, Number(v.sessions) || 1);
            return (
              <article key={k} data-key={k} className={`card card--line trc-card${v.on ? '' : ' is-off'}${g ? ' is-group' : ''}`}>
                <div className="trc-card__top">
                  <div className="trc-head">
                    <span className="trc-ic"><Icon name={ICON[k] || 'target'} /></span>
                    <div className="trc-head__t">
                      {/* Empty = the standard name, translated automatically; anything typed is the trainer's own name */}
                      <input type="text" className="trc-name" value={v.name || ''} placeholder={stdName(k)} maxLength={40}
                        aria-label={`${t('tr.pr.name')}: ${label(k)}`} onChange={(e) => set(k, { name: e.target.value })} />
                      <span className="trc-kind">
                        <Icon name={g ? 'users' : 'user'} size="xs" />{g ? t('tr.pr.groupUpTo', { n: v.capacity }) : t('tr.kind.private')}
                      </span>
                    </div>
                    <button type="button" className="dash-switch" role="switch" aria-checked={v.on} aria-label={label(k)} onClick={() => set(k, { on: !v.on })} />
                  </div>

                  <div className="trc-price">
                    <label className="trc-money">
                      <input type="number" min="0" step="any" value={shown(v)} aria-label={`${label(k)} · ${t('tr.pr.price', { cur: sym })}`}
                        onChange={(e) => set(k, { price: e.target.value === '' ? '' : Number(e.target.value), cur })} />
                      <span>{sym}</span>
                    </label>
                    <small>{t('tr.pr.perCourse')} · <b>{t('tr.pr.perSession', { p: perSession(v) })}</b></small>
                  </div>

                  <div className="trc-dots" aria-hidden="true">{Array.from({ length: Math.min(n, 30) }, (_, i) => <i key={i} />)}</div>

                  <div className="trc-facts">
                    <div className="trc-fact"><small>{t('tr.pr.sessions')}</small>{stepper(k, 'sessions', n)}</div>
                    <div className="trc-fact"><small>{t('tr.pr.length')}</small>{stepper(k, 'min', dur(v.min))}</div>
                    <div className="trc-fact trc-fact--wide">
                      <small>{t('tr.pr.format')}</small>
                      <div className="trc-format">
                        <div className="gr-seg">
                          <button type="button" aria-pressed={!g} onClick={() => setKind(k, 'private')}><Icon name="user" size="xs" /> {t('tr.kind.private')}</button>
                          <button type="button" aria-pressed={g} onClick={() => setKind(k, 'group')}><Icon name="users" size="xs" /> {t('tr.kind.group')}</button>
                        </div>
                        {g && stepper(k, 'capacity', t('tr.pr.dogsN', { n: v.capacity }))}
                      </div>
                      {g && (
                        <div className="trc-seats" title={t('tr.pr.seats', { n: dogs.length, m: v.capacity })}>
                          {Array.from({ length: Math.min(Number(v.capacity) || 0, 20) }, (_, i) => <i key={i} className={i < dogs.length ? 'is-taken' : ''} />)}
                          <span>{t('tr.pr.seats', { n: dogs.length, m: v.capacity })}</span>
                        </div>
                      )}
                    </div>
                  </div>
                </div>

                <div className="trc-card__foot">
                  {dogs.length ? (
                    <span className="trc-faces">
                      {dogs.slice(0, 4).map((s, i) => <img key={i} src={s.img} alt="" title={s.pet} />)}
                      <span>{t('tr.pr.students', { n: dogs.length })}</span>
                    </span>
                  ) : <span className="muted trc-none">{t('tr.pr.noStudents')}</span>}
                  {locked(k)
                    ? <span className="trc-lock" title={t('tr.pr.locked')} aria-label={t('tr.pr.locked')}><Icon name="lock" size="xs" /></span>
                    : <button type="button" className="icon-btn icon-btn--plain" title={t('tr.pr.remove')} aria-label={`${t('tr.pr.remove')}: ${label(k)}`} onClick={() => remove(k)}><Icon name="trash-2" size="sm" /></button>}
                </div>
              </article>
            );
          })}
          <button type="button" className="trc-add" onClick={addCourse}>
            <span className="trc-add__ic"><Icon name="plus" /></span>
            <b>{t('tr.pr.add')}</b>
            <small className="muted">{t('tr.pr.addSub')}</small>
          </button>
        </div>

        {err && <p className="hint is-shown" style={{ marginTop: '.75rem' }}><Icon name="alert-circle" size="xs" /> {t('tr.pr.needOne')}</p>}
        <div className={`grm-save${dirty ? ' is-dirty' : ''}`}>
          <p><span className="grm-save__dot" />{dirty ? t('tr.pr.dirty') : t('tr.pr.nameHint')}</p>
          <button type="button" className="btn btn--line btn--sm" disabled={!dirty} onClick={() => { setP(saved); setErr(false); }}>{t('dash.cancel')}</button>
          <button type="submit" className="btn btn--primary btn--sm" disabled={!dirty}><Icon name="check" size="sm" /> {t('tr.pr.save')}</button>
        </div>
      </form>
    </section>
  );
}
