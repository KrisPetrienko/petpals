/* "Salon listing" (route /groomer/listing): what owners see in the salon's profile besides the price list —
   who it grooms (species, sizes, what it is good at), the salon (where it works, experience, about, photos),
   the works gallery (before / after photos from the visit history, each can be hidden) and client reminders.
   On the right a live preview built from the same sections as the profile on the home page
   (components/ListingSections.jsx). Shape of the saved listing: lib/salonProfile.js. */
import { useEffect, useMemo, useRef, useState } from 'react';
import Icon from '../../../components/Icon.jsx';
import ListingSections, { salonLabels } from '../../../components/ListingSections.jsx';
import { parsePlace } from '../../../lib/places.js';
import { proById } from '../../../lib/pros.js';
import { readImages, ymd } from '../../../lib/utils.js';
import { REMIND_VARS, fillRemind, MAX_SALON_PHOTOS, SALON_PETS, SALON_PLACES, SALON_SIZES, SALON_SKILLS, shownWorks, worksOf } from '../../../lib/salonProfile.js';
import { useDash, useFmt } from '../../dashboard/shared.jsx';
import { SPECIES_EMOJI } from '../../provider/shared.jsx';

const TABS = [['pets', 'paw-print'], ['salon', 'store'], ['works', 'images'], ['clients', 'bell-ring']];
const toggle = (list, v) => (list.includes(v) ? list.filter((x) => x !== v) : [...list, v]);

export default function Listing() {
  const f = useFmt();
  const d = useDash();
  const { t } = f;
  const base = d.salon;
  const [s, setS] = useState(base);
  useEffect(() => { setS(base); }, [base]);
  const [tab, setTab] = useState('pets');
  const dirty = JSON.stringify(s) !== JSON.stringify(base);
  const set = (patch) => setS((x) => ({ ...x, ...patch }));
  const works = useMemo(() => worksOf(d.me?.id, d.clients), [d.me?.id, d.clients]);
  const shown = shownWorks(s, works);
  // one tile per photo (two visits with the same shot = one work) — the grid shows exactly what owners see
  const photoId = (url) => String(url).split('?')[0];
  const kept = works.filter((w, i) => !s.hiddenWorks.includes(w.key) && works.findIndex((x) => !s.hiddenWorks.includes(x.key) && photoId(x.after) === photoId(w.after)) === i);
  const removed = new Set(works.filter((w) => s.hiddenWorks.includes(w.key)).map((w) => photoId(w.after))).size;
  // × removes the photo — every visit that has this same shot
  const removeWork = (w) => set({ hiddenWorks: [...new Set([...s.hiddenWorks, ...works.filter((x) => photoId(x.after) === photoId(w.after)).map((x) => x.key)])] });

  /* Reminder text: kept with {pet} {date} {time} {salon}; in the editor those read in the salon's language ({кличка}…) */
  const remindRef = useRef(null);
  const tok = (k) => `{${t('sal.tok.' + k)}}`;
  const toLocal = (txt) => REMIND_VARS.reduce((x, k) => x.split(`{${k}}`).join(tok(k)), txt);
  const toCanon = (txt) => REMIND_VARS.reduce((x, k) => x.split(tok(k)).join(`{${k}}`), txt);
  const stdRemind = t('gr.msg.remind');
  const remindText = s.remindText || stdRemind;
  const setRemind = (local) => { const c = toCanon(local); set({ remindText: c.trim() === stdRemind ? '' : c }); };
  function insertTok(k) {
    const el = remindRef.current;
    const local = toLocal(remindText);
    const at = el ? el.selectionStart : local.length, end = el ? el.selectionEnd : local.length;
    setRemind(local.slice(0, at) + tok(k) + local.slice(end));
    setTimeout(() => { if (el) { el.focus(); const pos = at + tok(k).length; el.setSelectionRange(pos, pos); } }, 0);
  }
  const example = fillRemind(remindText, { pet: 'Rocky', date: f.shortDate(ymd(new Date(Date.now() + 864e5))), time: '11:00', salon: d.account.profile.business || d.me?.name });

  function addPhotos(files) {
    readImages(files, MAX_SALON_PHOTOS - s.photos.length, 900).then((urls) => {
      if (urls.length) setS((x) => ({ ...x, photos: [...x.photos, ...urls].slice(0, MAX_SALON_PHOTOS) }));
    });
  }

  /* ---------- live preview: the same sections as the profile on the home page ---------- */
  const me = proById(d.me?.id);
  const place = parsePlace(d.account.profile);
  const svcRows = Object.entries(d.prices).filter(([, v]) => v.on).map(([k, v]) => {
    const ps = s.sizes.map((z) => Number(v.price[z]) || 0).filter((x) => x > 0);
    const lo = ps.length ? Math.min(...ps) : 0, hi = ps.length ? Math.max(...ps) : 0;
    return { k, icon: 'scissors', name: d.grSvc(k), sub: t('gr.min', { n: v.min }), priceText: lo === hi ? f.money(lo) : `${f.money(lo)}–${f.money(hi)}` };
  });
  const rated = d.pro.rating != null;
  const caption = (w) => w.services.map(d.grSvc).join(' + ');

  return (
    <section className="dash-view">
      <h1 className="dash-h1">{t('sal.title')}</h1>
      <p className="dash-lead">{t('sal.lead')}</p>

      <div className="anq">
        <div className="anq__main">
          <div className="dash-tabs anq__tabs" role="tablist">
            {TABS.map(([k, ic]) => (
              <button key={k} type="button" role="tab" aria-selected={tab === k} onClick={() => setTab(k)}>
                <Icon name={ic} size="xs" /> {t('sal.tab.' + k)}
              </button>
            ))}
          </div>

          {tab === 'pets' && (
            <div className="card card--line pro-panel anq__panel">
              <div>
                <h3 className="anq__h"><Icon name="paw-print" size="sm" /> {t('anq.species')}</h3>
                <div className="dash-chips">
                  {SALON_PETS.map((p) => <button key={p} type="button" className="chip" aria-pressed={s.pets.includes(p)} onClick={() => { const pets = toggle(s.pets, p); if (pets.length) set({ pets }); }}>{SPECIES_EMOJI[p]} {t('pet.' + p)}</button>)}
                </div>
              </div>
              {s.pets.includes('dog') && (
                <div>
                  <h3 className="anq__h"><Icon name="ruler" size="sm" /> {t('anq.sizes')} <small className="muted">{t('sal.sizesD')}</small></h3>
                  <div className="dash-chips">
                    {SALON_SIZES.map((z) => <button key={z} type="button" className="chip" aria-pressed={s.sizes.includes(z)} onClick={() => { const sizes = toggle(s.sizes, z); if (sizes.length) set({ sizes }); }}>{t('gr.size.' + z)}</button>)}
                  </div>
                </div>
              )}
              <div>
                <h3 className="anq__h"><Icon name="sparkles" size="sm" /> {t('sal.skills')}</h3>
                <div className="dash-chips">
                  {SALON_SKILLS.map((k) => <button key={k} type="button" className="chip" aria-pressed={s.skills.includes(k)} onClick={() => set({ skills: toggle(s.skills, k) })}>{t('sal.skill.' + k)}</button>)}
                </div>
              </div>
              <p className="anq__hint"><Icon name="scissors" size="xs" /> {t('sal.pricesHint')} <button type="button" className="link-btn" onClick={() => d.go('prices')}>{t('gr.nav.prices')} →</button></p>
            </div>
          )}

          {tab === 'salon' && (
            <div className="card card--line pro-panel anq__panel">
              <div>
                <h3 className="anq__h"><Icon name="map-pin" size="sm" /> {t('sal.where')}</h3>
                <div className="sal-places">
                  {SALON_PLACES.map((k) => (
                    <button key={k} type="button" className="sal-place" aria-pressed={s.place === k} onClick={() => set({ place: k })}>
                      <Icon name={k === 'salon' ? 'store' : k === 'mobile' ? 'car' : 'route'} size="sm" />
                      <b>{t('sal.place.' + k)}</b><small>{t('sal.place.' + k + '.d')}</small>
                    </button>
                  ))}
                </div>
                {s.place !== 'salon' && (
                  <div className="dash-chips" style={{ marginTop: '.75rem' }} role="group" aria-label={t('sal.mobileKm')}>
                    <span className="muted" style={{ fontSize: '.8rem', alignSelf: 'center' }}>{t('sal.mobileKm')}</span>
                    {[5, 10, 20, 30].map((km) => <button key={km} type="button" className="chip" aria-pressed={s.mobileKm === km} onClick={() => set({ mobileKm: km })}>{t('unit.km', { km })}</button>)}
                  </div>
                )}
              </div>
              <div>
                <span className="anq__lbl">{t('anq.years')}</span>
                <div className="anq-step">
                  <button type="button" aria-label="−" onClick={() => set({ years: Math.max(0, (s.years || 0) - 1) })}><Icon name="minus" size="xs" /></button>
                  <b>{s.years ?? 0}</b>
                  <button type="button" aria-label="+" onClick={() => set({ years: Math.min(50, (s.years || 0) + 1) })}><Icon name="plus" size="xs" /></button>
                  <em>{t('anq.yearsU')}</em>
                </div>
              </div>
              <div className="field field--top"><Icon name="pen-line" /><div className="field__body">
                <label htmlFor="salAbout">{t('sal.about')}</label>
                <textarea id="salAbout" rows="4" maxLength={500} placeholder={t('sal.aboutPh')} value={s.about} onChange={(e) => set({ about: e.target.value })} />
              </div></div>
              <div>
                <h3 className="anq__h"><Icon name="camera" size="sm" /> {t('sal.photosH')} <small className="muted">{t('sal.photosD', { n: MAX_SALON_PHOTOS })}</small></h3>
                <div className="anq-photos">
                  {s.photos.map((src, i) => (
                    <figure key={i}>
                      <img src={src} alt="" />
                      <button type="button" aria-label={t('anq.photoDel')} onClick={() => set({ photos: s.photos.filter((_, j) => j !== i) })}><Icon name="x" size="xs" /></button>
                    </figure>
                  ))}
                  {s.photos.length < MAX_SALON_PHOTOS && (
                    <label className="anq-photos__add">
                      <Icon name="image-plus" /> {t('anq.photo')}
                      <input type="file" accept="image/*" multiple hidden onChange={(e) => { addPhotos(e.target.files); e.target.value = ''; }} />
                    </label>
                  )}
                </div>
              </div>
              <p className="anq__hint"><Icon name="info" size="xs" /> {t('sal.langsHint')} <button type="button" className="link-btn" onClick={() => d.go('profile')}>{t('acc.profile')} →</button></p>
            </div>
          )}

          {tab === 'works' && (
            <div className="card card--line pro-panel anq__panel">
              <label className="sal-switch">
                <span><b>{t('sal.showWorks')}</b><small>{t('sal.showWorksD')}</small></span>
                <button type="button" className="dash-switch" role="switch" aria-checked={s.showWorks} aria-label={t('sal.showWorks')} onClick={() => set({ showWorks: !s.showWorks })} />
              </label>
              {/* a grid of the photos; × takes one out of the gallery (the visit history keeps it) */}
              {kept.length ? (
                <>
                  <p className="muted" style={{ fontSize: '.8rem' }}>{t('sal.works.count', { n: kept.length })}</p>
                  <ul className={`sal-wgrid${s.showWorks ? '' : ' is-off'}`}>
                    {kept.map((w) => (
                      <li key={w.key}>
                        <img src={w.after} alt="" />
                        <span><b>{w.pet}</b>{f.shortDate(w.date)}</span>
                        <button type="button" className="sal-wgrid__x" aria-label={t('sal.work.del', { pet: w.pet })} title={t('sal.work.del', { pet: w.pet })}
                          onClick={() => removeWork(w)}><Icon name="x" size="xs" /></button>
                      </li>
                    ))}
                  </ul>
                </>
              ) : <p className="pro-empty">{t(works.length ? 'sal.works.allRemoved' : 'sal.works.none')}</p>}
              {removed > 0 && (
                <p className="muted" style={{ fontSize: '.8rem' }}>{t('sal.works.removed', { n: removed })}{' '}
                  <button type="button" className="link-btn" onClick={() => set({ hiddenWorks: [] })}>{t('sal.works.restore')}</button></p>
              )}
              <p className="anq__hint"><Icon name="camera" size="xs" /> {t('sal.works.hint')}</p>
            </div>
          )}

          {tab === 'clients' && (
            <div className="card card--line pro-panel anq__panel">
              <label className="sal-switch">
                <span><b>{t('sal.autoRemind')}</b><small>{t('sal.autoRemindD')}</small></span>
                <button type="button" className="dash-switch" role="switch" aria-checked={s.autoRemind} aria-label={t('sal.autoRemind')} onClick={() => set({ autoRemind: !s.autoRemind })} />
              </label>
              <div>
                <h3 className="anq__h"><Icon name="repeat" size="sm" /> {t('sal.rebook')} <small className="muted">{t('sal.rebookD')}</small></h3>
                <div className="dash-chips">
                  {[4, 6, 8, 12].map((w) => <button key={w} type="button" className="chip" aria-pressed={s.rebookWeeks === w} onClick={() => set({ rebookWeeks: w })}>{t('sal.weeksN', { n: w })}</button>)}
                </div>
              </div>
              <div>
                <h3 className="anq__h"><Icon name="pen-line" size="sm" /> {t('sal.remindText')} <small className="muted">{t('sal.remindTextD')}</small></h3>
                <div className="field field--top"><div className="field__body">
                  <textarea ref={remindRef} rows="4" maxLength={600} aria-label={t('sal.remindText')} value={toLocal(remindText)} onChange={(e) => setRemind(e.target.value)} />
                </div></div>
                <div className="dash-chips sal-toks">
                  <span className="muted">{t('sal.tok.insert')}</span>
                  {REMIND_VARS.map((k) => <button key={k} type="button" className="chip" onClick={() => insertTok(k)}><Icon name="plus" size="xs" /> {tok(k)}</button>)}
                  {s.remindText && <button type="button" className="link-btn" style={{ marginLeft: 'auto' }} onClick={() => set({ remindText: '' })}><Icon name="rotate-ccw" size="xs" /> {t('sal.remindStd')}</button>}
                </div>
              </div>
              <div className="sal-example">
                <small>{t('sal.example')}</small>
                <p>{example}</p>
              </div>
            </div>
          )}

          {dirty && (
            <div className="anq-bar">
              <p>{t('anq.dirty')}</p>
              <button type="button" className="btn btn--line btn--sm" onClick={() => setS(base)}>{t('dash.cancel')}</button>
              <button type="button" className="btn btn--primary btn--sm" onClick={() => d.saveSalon(s)}><Icon name="check" size="sm" /> {t('pro.svc.save')}</button>
            </div>
          )}
        </div>

        <aside className="card card--line anq-pv">
          <p className="anq-pv__lbl">{t('anq.preview')} <span className="anq-pv__live"><i />{t('anq.live')}</span></p>
          <div className="anq-pv__cover" aria-hidden="true" />
          <div className="anq-pv__head">
            <img src={d.account.avatar} alt="" />
            <div>
              <h3>{me?.name || d.me?.name}</h3>
              <p>{[me ? t('prole.' + me.roleKey) : null, place.city, s.years ? t('anq.expN', { n: s.years }) : null].filter(Boolean).join(' · ')}</p>
            </div>
          </div>
          <div className="anq-pv__badges">
            {me?.verified && <span className="pill pill--accent"><Icon name="badge-check" size="xs" /> {t('card.verified')}</span>}
            {rated ? <span className="pill pill--star">★ {f.num(d.pro.rating)} · {t('prof.reviewsN', { n: d.pro.reviews })}</span>
              : <span className="pill pill--secondary">★ {t('anq.new')}</span>}
          </div>
          <div className="prof__body anq-pv__body">
            <ListingSections svcs={svcRows} fmt={f.money} {...salonLabels(t, s)} about={s.about.trim()}
              salon={{ photos: s.photos, works: shown.map((w) => ({ ...w, caption: caption(w) })) }} />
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
