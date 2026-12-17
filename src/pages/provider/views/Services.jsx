/* "My listing" (route /sitter/services): everything owners see in a sitter's profile, in three tabs —
   services & prices (walks / visits in 30 and / or 60 min, each with its own price; boarding per night; a surcharge for
   every further pet), the pets taken (species, dog sizes, skills), about me & home (experience, languages, text, the
   home for boarding guests). On the right a live preview built from the same sections as the profile on the home page
   (components/ListingSections.jsx). Prices are typed in the market's currency (settings.priceCur).
   Shape of the saved settings: lib/sitterProfile.js. Languages are kept in the account profile (one line). */
import { useEffect, useMemo, useState } from 'react';
import Icon from '../../../components/Icon.jsx';
import ListingSections, { takesLabels } from '../../../components/ListingSections.jsx';
import { parsePlace } from '../../../lib/places.js';
import { curSymbol, moneyAs, priceIn, readImages } from '../../../lib/utils.js';
import { marketOf } from '../../../lib/markets.js';
import { proById } from '../../../lib/pros.js';
import {
  DURS, HOME_FLAGS, HOME_TYPES, LANGS, MAX_PHOTOS, PETS, SIZES, SKILLS, TIMED,
  durPrices, joinLangs, normSettings, parseLangList, suggest60,
} from '../../../lib/sitterProfile.js';
import { useDash, useFmt } from '../../dashboard/shared.jsx';
import { SERVICES } from '../../dashboard/data.js';
import { SPECIES_EMOJI } from '../shared.jsx';

const UNIT = { walking: 'walk', sitting: 'visit', boarding: 'night', vetVisit: 'visit', taxi: 'trip' };
const TABS = [['svc', 'tags'], ['pets', 'paw-print'], ['about', 'house']];
const toggle = (list, v) => (list.includes(v) ? list.filter((x) => x !== v) : [...list, v]);

/* The form's starting point: the saved listing, prices in the sitter's currency, languages from the profile */
function draftOf(settings, profile) {
  const st = normSettings(settings);
  const cur = st.priceCur || marketOf().currency;
  const inCur = (v, amount) => priceIn(amount, v.cur || cur, cur);
  const services = Object.fromEntries(Object.entries(st.services).map(([k, v]) => [k, {
    ...v, cur, price: inCur(v, v.price), ...(TIMED.includes(k) ? { p60: inCur(v, v.p60) } : {}),
  }]));
  return { ...st, priceCur: cur, services, langs: parseLangList(profile.langs) };
}

export default function Services() {
  const f = useFmt();
  const d = useDash();
  const { t, locale } = f;
  const base = useMemo(() => draftOf(d.settings, d.account.profile), [d.settings, d.account.profile]);
  const [s, setS] = useState(base);
  useEffect(() => { setS(base); }, [base]); // saved (or changed in another tab) → the form starts from it again
  const [tab, setTab] = useState('svc');
  const [err, setErr] = useState(false);
  const [langIn, setLangIn] = useState('');
  const dirty = JSON.stringify(s) !== JSON.stringify(base);
  const cur = s.priceCur;
  const fmt = (a) => moneyAs(locale, a, cur);

  const set = (patch) => setS((x) => ({ ...x, ...patch }));
  const setSvc = (k, patch) => { setS((x) => ({ ...x, services: { ...x.services, [k]: { ...x.services[k], ...patch } } })); setErr(false); };
  const num = (e) => (e.target.value === '' ? '' : Math.max(0, Number(e.target.value)));
  /* tick / untick 30 or 60 min — one of them always stays */
  function toggleDur(k, min) {
    const v = s.services[k], key = min === 30 ? 'o30' : 'o60', other = min === 30 ? 'o60' : 'o30';
    if (v[key] && !v[other]) return;
    setSvc(k, { [key]: !v[key], ...(min === 60 && !v.o60 && !v.p60 ? { p60: suggest60(v.price) } : {}) });
    if (!v[key]) setTimeout(() => document.getElementById(`anq-${k}-${min}`)?.select(), 0);
  }
  function addLang() {
    const name = langIn.trim();
    if (!name) return;
    const known = [...LANGS, ...s.langs].find((l) => l.localeCompare(name, undefined, { sensitivity: 'base' }) === 0);
    const v = known || name.charAt(0).toUpperCase() + name.slice(1);
    if (!s.langs.includes(v)) set({ langs: [...s.langs, v] });
    setLangIn('');
  }
  function addPhotos(files) {
    readImages(files, MAX_PHOTOS - s.home.photos.length, 900).then((urls) => {
      if (urls.length) setS((x) => ({ ...x, home: { ...x.home, photos: [...x.home.photos, ...urls].slice(0, MAX_PHOTOS) } }));
    });
  }

  function save() {
    if (!Object.values(s.services).some((v) => v.on)) { setErr(true); setTab('svc'); return; }
    const { langs, ...rest } = s;
    d.saveSettings({
      ...rest,
      services: Object.fromEntries(Object.entries(rest.services).map(([k, v]) => [k, {
        ...v, cur, price: Math.max(1, Number(v.price) || 1), ...(TIMED.includes(k) ? { p60: Math.max(1, Number(v.p60) || suggest60(v.price)) } : {}),
      }])),
      extra: { on: rest.extra.on, v: Math.max(0, Number(rest.extra.v) || 0) },
    });
    if (joinLangs(langs) !== joinLangs(base.langs)) d.account.setProfile({ ...d.account.profile, langs: joinLangs(langs) });
  }

  /* ---------- live preview: the same sections as the profile on the home page ---------- */
  const me = proById(d.me?.id);
  const place = parsePlace(d.account.profile);
  const svcRows = Object.entries(s.services).filter(([, v]) => v.on).map(([k, v]) => ({
    k, icon: SERVICES[k]?.icon, name: f.svcName(k), unit: t('anq.unit.' + UNIT[k]),
    rows: TIMED.includes(k) ? durPrices(v).map(([m, p]) => [m, Number(p) || 0]) : [[null, Number(v.price) || 0]],
  }));
  const rated = d.pro.rating != null;

  return (
    <section className="dash-view">
      <h1 className="dash-h1">{t('pro.nav.services')}</h1>
      <p className="dash-lead">{t('anq.lead')}</p>

      <div className="anq">
        <div className="anq__main">
          <div className="dash-tabs anq__tabs" role="tablist">
            {TABS.map(([k, ic]) => (
              <button key={k} type="button" role="tab" aria-selected={tab === k} onClick={() => setTab(k)}>
                <Icon name={ic} size="xs" /> {t('anq.tab.' + k)}
              </button>
            ))}
          </div>

          {tab === 'svc' && (
            <div className="card card--line pro-panel anq__panel">
              <div>
                <h3 className="anq__h"><Icon name="tags" size="sm" /> {t('pro.svc.offer')}</h3>
                <p className="anq__hint">{t('anq.svcHint')}</p>
                {Object.entries(s.services).map(([k, v]) => (
                  <div key={k} className={`anq-svc${v.on ? '' : ' is-off'}`}>
                    <button type="button" className="dash-switch" role="switch" aria-checked={v.on} aria-label={f.svcName(k)} onClick={() => setSvc(k, { on: !v.on })} />
                    <span className="anq-svc__name">
                      <span className="anq-svc__ico"><Icon name={SERVICES[k]?.icon || 'paw-print'} size="sm" /></span>
                      <span>{f.svcName(k)}<small>{t('anq.unit.' + UNIT[k])}</small></span>
                    </span>
                    <span className="anq-svc__ctl">
                      {TIMED.includes(k) ? DURS.map((m) => {
                        const on = m === 30 ? v.o30 : v.o60;
                        return (
                          <span key={m} className={`anq-dur${on ? ' is-on' : ''}`}>
                            <button type="button" className="anq-dur__t" aria-pressed={on} disabled={!v.on} onClick={() => toggleDur(k, m)}>
                              <i className="anq-dur__box"><Icon name="check" size="xs" /></i>{t('anq.minN', { n: m })}
                            </button>
                            {on && (
                              <label className="anq-dur__p">
                                <input id={`anq-${k}-${m}`} type="number" min="1" step="any" disabled={!v.on} value={m === 30 ? v.price : v.p60}
                                  aria-label={`${f.svcName(k)} · ${t('anq.minN', { n: m })}`} onChange={(e) => setSvc(k, m === 30 ? { price: num(e) } : { p60: num(e) })} />
                                <span>{curSymbol(cur)}</span>
                              </label>
                            )}
                          </span>
                        );
                      }) : (
                        <label className="anq-price">
                          <input type="number" min="1" step="any" disabled={!v.on} value={v.price} aria-label={f.svcName(k)} onChange={(e) => setSvc(k, { price: num(e) })} />
                          <span>{curSymbol(cur)}</span>
                        </label>
                      )}
                    </span>
                  </div>
                ))}
                {err && <p className="hint is-shown" style={{ marginTop: '.5rem' }}><Icon name="alert-circle" size="xs" /> {t('pro.svc.needOne')}</p>}
              </div>
              <div className={`anq-extra${s.extra.on ? '' : ' is-off'}`}>
                <button type="button" className="dash-switch" role="switch" aria-checked={s.extra.on} aria-label={t('anq.extra')} onClick={() => set({ extra: { ...s.extra, on: !s.extra.on } })} />
                <span><b>{t('anq.extra')}</b><small>{t('anq.extraD')}</small></span>
                <label className="anq-price">
                  <input type="number" min="0" step="any" disabled={!s.extra.on} value={s.extra.v} aria-label={t('anq.extra')} onChange={(e) => set({ extra: { ...s.extra, v: num(e) } })} />
                  <span>+ {curSymbol(cur)}</span>
                </label>
              </div>
            </div>
          )}

          {tab === 'pets' && (
            <div className="card card--line pro-panel anq__panel">
              <div>
                <h3 className="anq__h"><Icon name="paw-print" size="sm" /> {t('anq.species')}</h3>
                <div className="dash-chips">
                  {PETS.map((p) => <button key={p} type="button" className="chip" aria-pressed={s.pets.includes(p)} onClick={() => { const pets = toggle(s.pets, p); if (pets.length) set({ pets }); }}>{SPECIES_EMOJI[p]} {t('pet.' + p)}</button>)}
                </div>
                {s.pets.includes('other') && <div className="field kind-field" style={{ marginTop: '.6rem' }}><Icon name="paw-print" /><div className="field__body"><label>{t('anq.otherWhich')}</label><input autoComplete="off" placeholder={t('anq.otherPh')} value={s.otherPets || ''} onChange={(e) => set({ otherPets: e.target.value })} /></div></div>}
              </div>
              {s.pets.includes('dog') && (
                <div>
                  <h3 className="anq__h"><Icon name="ruler" size="sm" /> {t('anq.sizes')}</h3>
                  <div className="dash-chips">
                    {SIZES.map((z) => <button key={z} type="button" className="chip" aria-pressed={s.sizes.includes(z)} onClick={() => { const sizes = toggle(s.sizes, z); if (sizes.length) set({ sizes }); }}>{t('anq.size.' + z)}</button>)}
                  </div>
                </div>
              )}
              <div>
                <h3 className="anq__h"><Icon name="heart-pulse" size="sm" /> {t('anq.skills')}</h3>
                <div className="dash-chips">
                  {SKILLS.map((k) => <button key={k} type="button" className="chip" aria-pressed={s.skills.includes(k)} onClick={() => set({ skills: toggle(s.skills, k) })}>{t('anq.skill.' + k)}</button>)}
                </div>
              </div>
            </div>
          )}

          {tab === 'about' && (
            <div className="card card--line pro-panel anq__panel">
              <div className="anq__row2">
                <div>
                  <span className="anq__lbl">{t('anq.years')}</span>
                  <div className="anq-step">
                    <button type="button" aria-label="−" onClick={() => set({ years: Math.max(0, (s.years || 0) - 1) })}><Icon name="minus" size="xs" /></button>
                    <b>{s.years ?? 0}</b>
                    <button type="button" aria-label="+" onClick={() => set({ years: Math.min(50, (s.years || 0) + 1) })}><Icon name="plus" size="xs" /></button>
                    <em>{t('anq.yearsU')}</em>
                  </div>
                </div>
                <div>
                  <span className="anq__lbl">{t('anq.langs')}</span>
                  <div className="dash-chips">
                    {LANGS.map((l) => (
                      <button key={l} type="button" className="chip" aria-pressed={s.langs.includes(l)} onClick={() => set({ langs: toggle(s.langs, l) })}>{l}</button>
                    ))}
                    {/* languages typed in by hand: always on, removed with × (a typo is gone in one click) */}
                    {s.langs.filter((l) => !LANGS.includes(l)).map((l) => (
                      <span key={l} className="chip anq-lang" aria-pressed="true">
                        {l}
                        <button type="button" aria-label={t('anq.langDel', { lang: l })} title={t('anq.langDel', { lang: l })}
                          onClick={() => set({ langs: s.langs.filter((x) => x !== l) })}><Icon name="x" size="xs" /></button>
                      </span>
                    ))}
                    <span className="anq-addlang">
                      <input value={langIn} maxLength={24} placeholder={t('anq.langAdd')} aria-label={t('anq.langAddBtn')}
                        onChange={(e) => setLangIn(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); addLang(); } }} />
                      <button type="button" aria-label={t('anq.langAddBtn')} onClick={addLang}><Icon name="plus" size="xs" /></button>
                    </span>
                  </div>
                </div>
              </div>
              <div className="field field--top"><Icon name="pen-line" /><div className="field__body">
                <label htmlFor="anqAbout">{t('anq.about')}</label>
                <textarea id="anqAbout" rows="4" maxLength={500} placeholder={t('anq.aboutPh')} value={s.about} onChange={(e) => set({ about: e.target.value })} />
              </div></div>
              {s.services.boarding?.on && (
                <div>
                  <h3 className="anq__h"><Icon name="house" size="sm" /> {t('anq.home')} <small className="muted">{t('anq.homeD')}</small></h3>
                  <div className="anq-seg" role="group" aria-label={t('anq.home')}>
                    {HOME_TYPES.map((h) => <button key={h} type="button" aria-pressed={s.home.type === h} onClick={() => set({ home: { ...s.home, type: h } })}>{t('anq.homeType.' + h)}</button>)}
                  </div>
                  <div className="dash-chips" style={{ marginTop: '.85rem' }}>
                    {HOME_FLAGS.map((x) => <button key={x} type="button" className="chip" aria-pressed={s.home.flags.includes(x)} onClick={() => set({ home: { ...s.home, flags: toggle(s.home.flags, x) } })}>{t('anq.flag.' + x)}</button>)}
                  </div>
                  <div className="anq-photos">
                    {s.home.photos.map((src, i) => (
                      <figure key={i}>
                        <img src={src} alt="" />
                        <button type="button" aria-label={t('anq.photoDel')} onClick={() => set({ home: { ...s.home, photos: s.home.photos.filter((_, j) => j !== i) } })}><Icon name="x" size="xs" /></button>
                      </figure>
                    ))}
                    {s.home.photos.length < MAX_PHOTOS && (
                      <label className="anq-photos__add">
                        <Icon name="image-plus" /> {t('anq.photo')}
                        <input type="file" accept="image/*" multiple hidden onChange={(e) => { addPhotos(e.target.files); e.target.value = ''; }} />
                      </label>
                    )}
                  </div>
                </div>
              )}
            </div>
          )}

          {dirty && (
            <div className="anq-bar">
              <p>{t('anq.dirty')}</p>
              <button type="button" className="btn btn--line btn--sm" onClick={() => { setS(base); setErr(false); }}>{t('dash.cancel')}</button>
              <button type="button" className="btn btn--primary btn--sm" onClick={save}><Icon name="check" size="sm" /> {t('pro.svc.save')}</button>
            </div>
          )}
        </div>

        <aside className="card card--line anq-pv">
          <p className="anq-pv__lbl">{t('anq.preview')} <span className="anq-pv__live"><i />{t('anq.live')}</span></p>
          <div className="anq-pv__cover" aria-hidden="true" />
          <div className="anq-pv__head">
            <img src={d.pro.img} alt="" />
            <div>
              <h3>{`${d.pro.first || ''} ${d.pro.last || ''}`.trim() || d.me?.name}</h3>
              <p>{[me ? t('prole.' + me.roleKey) : null, place.city, s.years ? t('anq.expN', { n: s.years }) : null].filter(Boolean).join(' · ')}</p>
            </div>
          </div>
          <div className="anq-pv__badges">
            {me?.verified && <span className="pill pill--accent"><Icon name="badge-check" size="xs" /> {t('card.verified')}</span>}
            {rated ? <span className="pill pill--star">★ {f.num(d.pro.rating)} · {t('prof.reviewsN', { n: d.pro.reviews })}</span>
              : <span className="pill pill--secondary">★ {t('anq.new')}</span>}
          </div>
          <div className="prof__body anq-pv__body">
            <ListingSections svcs={svcRows} fmt={fmt} extra={s.extra.on ? Number(s.extra.v) || 0 : 0}
              {...takesLabels(t, { pets: s.pets, otherPets: s.otherPets, sizes: s.pets.includes('dog') ? s.sizes : [], skills: s.skills })}
              langs={s.langs} about={s.about.trim()} home={s.services.boarding?.on ? s.home : null} />
          </div>
          {me && (
            <div className="anq-pv__foot">
              <a className="btn btn--line btn--sm btn--block" href={'/?profile=' + encodeURIComponent(me.slug)} target="_blank" rel="noreferrer">
                <Icon name="external-link" size="sm" /> {t('anq.openPublic')}
              </a>
            </div>
          )}
        </aside>
      </div>
    </section>
  );
}
