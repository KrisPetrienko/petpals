/* Vet clinic — «Профиль клиники» (vet_cabinet_1.html): everything owners see, in one place. Contents on the left, the form
   by sections (clinic with name and address, hours and contact, what we do, vets, photos, prices for estimates, insurance),
   on the right how owners see the clinic and how complete the profile is. Name and address are the account's (the same
   fields «My profile» shows, and the point on the owners' map); the rest is lib/vet.js clinic.profile. Saving: the bar at
   the bottom, shown while something is changed. */
import { useEffect, useMemo, useRef, useState } from 'react';
import Icon from '../../components/Icon.jsx';
import { CityPicker, CountrySelect } from '../../components/PlacePickers.jsx';
import AddressPicker from '../../components/AddressPicker.jsx';
import { useDash, useFmt } from '../dashboard/shared.jsx';
import { VET_DEFAULT_LATE_FEE, VET_INSURANCE, VET_MAX_LATE_FEE, VET_PLANS, VET_SKILLS, clinicOf, quickName, saveClinic } from '../../lib/vet.js';
import { flagError, isPhone, isZipFI, phoneInput, readImages } from '../../lib/utils.js';
import { parsePlace, useCities } from '../../lib/places.js';
import { formPlace, isExact, placeOnMap } from '../../lib/geo.js';
import { companyOf } from '../../lib/company.js';
import { InsuranceCard, Switch } from './Plans.jsx';
import { ShareCard } from '../account/AccountView.jsx';

const SPECIES = ['dog', 'cat', 'other', 'bird'];
const DAYS = [[1, 'mon'], [2, 'tue'], [3, 'wed'], [4, 'thu'], [5, 'fri'], [6, 'sat'], [0, 'sun']]; // hours are keyed by getDay()
const SKILLS = VET_SKILLS;
const AMENITIES = [['parking', 'circle-parking'], ['stepFree', 'accessibility'], ['cards', 'credit-card']];
const SECTIONS = [['main', 'building-2'], ['hours', 'clock'], ['skills', 'stethoscope'], ['team', 'users'], ['photos', 'image'], ['quick', 'receipt'], ['ins', 'shield-plus']];
const MAX_PHOTOS = 8;
const QUICK_SHOWN = 6;

const draftOf = (id, t) => { const x = clinicOf(id); return { ...x.profile, quick: x.quick.map((q) => ({ ...q, name: quickName(t, q) })) }; };

export default function Clinic() {
  const d = useDash();
  const f = useFmt();
  const { t } = f;
  const id = d.me.id;
  const acc = d.account;
  const [c, setC] = useState(() => draftOf(id, t));
  const [cBase, setCBase] = useState(() => JSON.stringify(draftOf(id, t)));
  // the clinic's name and address live on the account (the same as in «My profile», and the point on the map)
  const aOf = () => formPlace({ ...acc.profile, ...parsePlace(acc.profile) });
  const [a, setA] = useState(aOf);
  const [aBase, setABase] = useState(() => JSON.stringify(aOf()));
  const { cities, loading: citiesLoading } = useCities(a.country);
  const [err, setErr] = useState({});
  const [vet, setVet] = useState({ name: '', role: '' });
  const [q, setQ] = useState({ name: '', price: '' });
  const [own, setOwn] = useState('');
  const [allQuick, setAllQuick] = useState(false);
  const [sec, setSec] = useState('main');
  const refs = useRef({});
  const secRefs = useRef({});
  const hours = d.hours || {};
  const biz = companyOf(id);
  const dirty = JSON.stringify(c) !== cBase || JSON.stringify(a) !== aBase;

  const set = (k) => (e) => setC({ ...c, [k]: e.target.value });
  const toggle = (k, v) => setC({ ...c, [k]: (c[k] || []).includes(v) ? c[k].filter((x) => x !== v) : [...(c[k] || []), v] });
  const setAddr = (patch) => { setA((x) => ({ ...x, ...patch })); setErr((x) => ({ ...x, ...Object.fromEntries(Object.keys(patch).map((k) => [k, false])) })); };
  const fixCity = (x) => (x && cities.find((y) => y.localeCompare(x, undefined, { sensitivity: 'base' }) === 0)) || x;

  // contents: highlight the section in view
  useEffect(() => {
    const io = new IntersectionObserver((es) => { const v = es.filter((e) => e.isIntersecting).sort((x, y) => x.boundingClientRect.top - y.boundingClientRect.top)[0]; if (v) setSec(v.target.dataset.sec); }, { rootMargin: '-20% 0px -65% 0px' });
    Object.values(secRefs.current).forEach((el) => el && io.observe(el));
    return () => io.disconnect();
  }, []);
  const go = (k) => secRefs.current[k]?.scrollIntoView({ behavior: 'smooth', block: 'start' });

  // how complete the profile is, and what to add next
  const checks = [
    ['about', (c.about || '').trim().length >= 40, 'main'], ['phone', isPhone(c.phone || ''), 'hours'], ['cover', !!c.cover, 'main'], ['logo', !!c.logo, 'main'],
    ['skills', (c.skills || []).length > 0, 'skills'], ['team', c.team.length > 0, 'team'], ['photos', c.photos.length >= 5, 'photos'], ['langs', !!(c.langs || '').trim(), 'hours'],
  ];
  const score = Math.round((checks.filter((x) => x[1]).length / checks.length) * 100);
  const todo = checks.filter((x) => !x[1]).slice(0, 3);

  async function addPhotos(files) {
    const urls = await readImages(files, MAX_PHOTOS - c.photos.length, 1000);
    setC((x) => ({ ...x, photos: [...x.photos, ...urls] }));
  }
  const onePic = (k, size) => async (e) => { const [url] = await readImages(e.target.files, 1, size); e.target.value = ''; if (url) setC((x) => ({ ...x, [k]: url })); };
  const vetPic = (i) => async (e) => { const [url] = await readImages(e.target.files, 1, 400); e.target.value = ''; if (url) setC((x) => ({ ...x, team: x.team.map((y, k) => (k === i ? { ...y, img: url } : y)) })); };

  function cancel() { setC(draftOf(id, t)); setA(aOf()); setErr({}); }
  function save() {
    const e = {};
    if (!String(a.business || '').trim()) { e.business = true; flagError(refs.current.business); }
    if (!isPhone(c.phone || '')) { e.phone = true; flagError(refs.current.phone); }
    if (c.night && !isPhone(c.night)) e.night = true;
    const city = String(a.city || '').trim();
    if (!city || (!citiesLoading && !cities.includes(city))) { e.city = true; flagError(refs.current.city); }
    if (!String(a.addr || '').trim()) { e.addr = true; flagError(refs.current.addr); }
    if (!String(a.zip || '').trim() || (a.country === 'FI' && !isZipFI(a.zip))) { e.zip = true; flagError(refs.current.zip); }
    setErr(e);
    if (Object.keys(e).length) {
      d.toast(t(e.business ? 'vet.cp2.nameErr' : e.phone || e.night ? 'vet.cp.phoneErr' : 'vet.cp2.addrErr'));
      go(e.phone || e.night ? 'hours' : 'main');
      return;
    }
    const { quick, ...profile } = c;
    profile.lateFee = Math.min(VET_MAX_LATE_FEE, Math.max(0, Number(profile.lateFee) || 0));
    // standard quick lines stay keys (they follow the language) unless renamed
    const base = clinicOf(id).quick;
    saveClinic(id, { profile, quick: quick.map((x) => { const std = base.find((b) => b.key && quickName(t, b) === x.name); return std ? { key: std.key, price: Number(x.price), maybe: !!x.maybe } : { name: x.name, price: Number(x.price), maybe: !!x.maybe }; }) });
    setCBase(JSON.stringify(c));
    if (JSON.stringify(a) !== aBase) {
      const { geo, geoOf, precision, ...rest } = a; // eslint-disable-line no-unused-vars
      const prof = Object.fromEntries(Object.entries(rest).map(([k, v]) => [k, String(v ?? '').trim()]));
      acc.setProfile(prof);
      setABase(JSON.stringify(a));
      // the clinic on the owners' map: the point picked / pinned, else the typed address looked up
      placeOnMap({ ...prof, geo, precision }).then((m) => {
        if (!m) { d.toast(t('acc.addrNotFound')); return; }
        acc.setProfile({ ...prof, ...m });
        if (!isExact(m.precision)) d.toast(t('adr.approxSaved'));
      });
    }
    d.toast(t('vet.cp.saved'));
  }

  // the preview: open now? (today's hours)
  const now = new Date();
  const h = hours[now.getDay()];
  const hhmm = `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;
  const openNow = h?.on && h.from <= hhmm && hhmm < h.to;
  const skillName = (k) => (SKILLS.includes(k) ? t('vet.cp2.sk.' + k) : k);
  const initials = useMemo(() => String(a.business || '').split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w[0]).join('').toUpperCase() || '+', [a.business]);
  const quickShown = allQuick ? c.quick : c.quick.slice(0, QUICK_SHOWN);

  const block = (k, children, cls = '') => (
    <div className={`card card--line vt-stack vt-cp__sec ${cls}`} data-sec={k} ref={(el) => { secRefs.current[k] = el; }}>{children}</div>
  );

  return (
    <section className="dash-view vt">
      <div className="dash-head">
        <div><h1 className="dash-h1">{t('vet.cp.title')}</h1><p className="muted">{t('vet.cp2.lead')}</p></div>
      </div>
      <div className="vt-cp">
        <nav className="vt-cp__toc" aria-label={t('vet.cp.title')}>
          {SECTIONS.filter(([k]) => k !== 'ins' || (!VET_PLANS && VET_INSURANCE)).map(([k, ic]) => {
            const left = checks.some((x) => x[2] === k && !x[1]);
            return <button key={k} type="button" aria-current={sec === k || undefined} onClick={() => go(k)}><Icon name={ic} size="sm" /> {t('vet.cp2.s.' + k)}<i className={left ? 'is-w' : ''} /></button>;
          })}
        </nav>

        <div className="vt-stack">
          {block('main', <>
            <h3>{t('vet.cp2.s.main')}</h3>
            <div className="vt-cp__cover">
              {c.cover ? <img src={c.cover} alt="" /> : <span className="vt-cp__cover-ph"><Icon name="image-plus" /></span>}
              <label className="vt-cp__logo" title={t('vet.cp2.logoBtn')}>
                {c.logo ? <img src={c.logo} alt="" /> : <b>{initials}</b>}
                <span><Icon name="camera" size="xs" /></span>
                <input type="file" accept="image/*" hidden onChange={onePic('logo', 300)} />
              </label>
              <div className="vt-cp__cover-btns">
                <label className="btn btn--xs vt-cp__glass"><Icon name="camera" size="xs" /> {t('vet.cp2.coverBtn')}<input type="file" accept="image/*" hidden onChange={onePic('cover', 1400)} /></label>
                {c.cover && <button type="button" className="btn btn--xs vt-cp__glass" aria-label={t('vet.e.remove')} onClick={() => setC({ ...c, cover: '' })}><Icon name="x" size="xs" /></button>}
              </div>
            </div>
            <div className="vt-f2">
              <label className={`vt-field${err.business ? ' is-error' : ''}`} ref={(el) => { refs.current.business = el; }}><span>{t('vet.cp2.name')} *</span>
                <input className="vt-inp" value={a.business || ''} onChange={(e) => { setA({ ...a, business: e.target.value }); setErr({ ...err, business: false }); }} /></label>
              <div className="vt-field"><span>{t('vet.cp2.yt')}</span>
                <div className="vt-cp__ro"><b>{biz.ytunnus || t('vet.cp2.ytNone')}</b><button type="button" className="link-btn" onClick={() => d.go('profile')}>{t('vet.cp2.ytEdit')}</button></div></div>
            </div>
            <div className="dash-grid-2 vt-cp__place">
              <CountrySelect id="cp-country" value={a.country}
                onChange={(x) => { setA((y) => (x === y.country ? y : { ...y, country: x, city: !y.country ? y.city : '', geo: null, precision: null })); setErr((y) => ({ ...y, city: false })); }} />
              <CityPicker id="cp-city" country={a.country} value={a.city || ''} error={err.city}
                fieldRef={(el) => { refs.current.city = el; }} onChange={(v) => { if (v !== a.city) setAddr({ city: v, geo: null, precision: null }); }} />
              <div className="dash-span-2">
                <AddressPicker id="cp" value={a} onChange={setAddr} country={a.country} fixCity={fixCity} streetLabel="vet.cp2.street" showUnit={false} privacy="clinic"
                  errors={err} fieldRef={(k, el) => { refs.current[k] = el; }} />
              </div>
            </div>
            <label className="vt-field"><span>{t('vet.cp.about')}</span><textarea className="vt-area" rows={3} maxLength={600} value={c.about} onChange={set('about')} placeholder={t('vet.cp.aboutPh')} />
              <small className="muted vt-cp__count">{(c.about || '').length} / 600</small></label>
            <div className="vt-field"><span>{t('vet.cp.species')}</span>
              <div className="vt-row" style={{ flexWrap: 'wrap' }}>{SPECIES.map((s) => <button key={s} type="button" className="chip chip--sm" aria-pressed={c.species.includes(s)} onClick={() => toggle('species', s)}>{t('anq.pets.' + s)}</button>)}</div>
              {c.species.includes('other') && <input className="vt-inp" style={{ marginTop: '.45rem' }} placeholder={t('anq.otherPh')} aria-label={t('anq.otherWhich')} value={c.otherSpecies || ''} onChange={set('otherSpecies')} />}</div>
          </>)}

          {block('hours', <>
            <div className="vt-row vt-row--between"><h3>{t('vet.cp2.s.hours')}</h3>
              <button type="button" className="btn btn--line btn--xs" onClick={d.openHours}><Icon name="clock" size="xs" /> {t('vet.cp.editHours')}</button></div>
            <div className="vt-hours">{DAYS.map(([n, k]) => { const x = hours[n]; return <div key={k} className={`${x?.on ? '' : 'is-off'}${n === now.getDay() ? ' is-today' : ''}`}><b>{t('vet.day.' + k)}</b>{x?.on ? `${x.from}–${x.to}` : '—'}</div>; })}</div>
            <div className="vt-f2">
              <label className={`vt-field${err.phone ? ' is-error' : ''}`} ref={(el) => { refs.current.phone = el; }}><span>{t('vet.cp.phone')} *</span>
                <input className="vt-inp" type="tel" value={c.phone} onChange={(e) => { setC({ ...c, phone: phoneInput(e.target.value) }); setErr({ ...err, phone: false }); }} placeholder="+358 …" /></label>
              <label className="vt-field"><span>{t('vet.cp2.langs')}</span><input className="vt-inp" value={c.langs || ''} onChange={set('langs')} placeholder="FI, SV, EN" /></label>
              {VET_PLANS && <label className={`vt-field${err.night ? ' is-error' : ''}`}><span>{t('vet.cp.night')}</span><input className="vt-inp" value={c.night} onChange={(e) => setC({ ...c, night: phoneInput(e.target.value) })} placeholder="+358 …" /></label>}
            </div>
            {VET_PLANS && <p className="vt-note"><Icon name="info" size="sm" /> {t('vet.cp.nightD')}</p>}
            <div className="vt-toggles">
              <div><span>{t('vet.cp.consult')}<small>{t('vet.cp.consultD')}</small></span><Switch on={c.consult} onChange={(consult) => setC({ ...c, consult })} label={t('vet.cp.consult')} /></div>
              <div><span>{t('vet.cp.urgent')}<small>{t('vet.cp.urgentD')}</small></span><Switch on={c.urgent} onChange={(urgent) => setC({ ...c, urgent })} label={t('vet.cp.urgent')} /></div>
            </div>
          </>)}

          {block('skills', <>
            <h3>{t('vet.cp2.s.skills')}</h3>
            <p className="muted" style={{ fontSize: '.85rem', marginTop: '-.4rem' }}>{t('vet.cp2.skillsD')}</p>
            <div className="vt-row" style={{ flexWrap: 'wrap' }}>
              {[...SKILLS, ...(c.skills || []).filter((x) => !SKILLS.includes(x))].map((k) => <button key={k} type="button" className="chip chip--sm" aria-pressed={(c.skills || []).includes(k)} onClick={() => toggle('skills', k)}>{skillName(k)}</button>)}
            </div>
            <div className="vt-own">
              <input value={own} maxLength={30} onChange={(e) => setOwn(e.target.value)} placeholder={t('vet.cp2.ownPh')} onKeyDown={(e) => { if (e.key === 'Enter' && own.trim()) { e.preventDefault(); toggle('skills', own.trim()); setOwn(''); } }} />
              <button type="button" className="btn btn--soft btn--xs" disabled={!own.trim() || (c.skills || []).includes(own.trim())} onClick={() => { toggle('skills', own.trim()); setOwn(''); }}><Icon name="plus" size="xs" /> {t('vet.cp2.own')}</button>
            </div>
            <div className="vt-row" style={{ flexWrap: 'wrap' }}>
              {AMENITIES.map(([k, ic]) => <button key={k} type="button" className="chip chip--sm" aria-pressed={(c.amenities || []).includes(k)} onClick={() => toggle('amenities', k)}><Icon name={ic} size="xs" /> {t('vet.cp2.am.' + k)}</button>)}
            </div>
          </>)}

          {block('team', <>
            <h3>{t('vet.cp2.s.team')}</h3>
            {c.team.map((x, i) => (
              <div key={i} className="vt-vet vt-cp__vet">
                <label className="vt-cp__vetpic" title={t('vet.cp2.vetPhoto')}>
                  {x.img ? <img src={x.img} alt="" /> : <span className="tile tile--sm tile--accent"><Icon name="stethoscope" size="sm" /></span>}
                  <input type="file" accept="image/*" hidden onChange={vetPic(i)} />
                </label>
                <div><b>{x.name}</b><small>{x.role}</small></div>
                <button type="button" className="icon-btn icon-btn--plain icon-btn--sm" aria-label={t('vet.e.remove')} onClick={() => setC({ ...c, team: c.team.filter((_, k) => k !== i) })}><Icon name="x" size="xs" /></button>
              </div>
            ))}
            <div className="vt-own vt-cp__addvet">
              <input value={vet.name} onChange={(e) => setVet({ ...vet, name: e.target.value })} placeholder={t('vet.cp.vetName')} />
              <input value={vet.role} onChange={(e) => setVet({ ...vet, role: e.target.value })} placeholder={t('vet.cp.vetRole')} />
              <button type="button" className="btn btn--soft btn--xs" disabled={!vet.name.trim()} onClick={() => { setC({ ...c, team: [...c.team, { name: vet.name.trim(), role: vet.role.trim(), img: '' }] }); setVet({ name: '', role: '' }); }}><Icon name="user-plus" size="xs" /> {t('vet.cp.addVet')}</button>
            </div>
          </>)}

          {block('photos', <>
            <div className="vt-row vt-row--between"><h3>{t('vet.cp2.s.photos')}</h3><span className="muted" style={{ fontSize: '.8rem' }}>{t('vet.cp2.photosD', { n: c.photos.length })}</span></div>
            <div className="vt-gal vt-cp__gal">
              {c.photos.map((p, i) => (
                <span key={i}><img src={p} alt="" /><button type="button" aria-label={t('vet.e.remove')} onClick={() => setC({ ...c, photos: c.photos.filter((_, k) => k !== i) })}><Icon name="x" size="xs" /></button></span>
              ))}
              {c.photos.length < MAX_PHOTOS && <label className="vt-gal__add"><Icon name="image-plus" /><input type="file" accept="image/*" multiple hidden onChange={(e) => { addPhotos(e.target.files); e.target.value = ''; }} /></label>}
            </div>
          </>)}

          {block('quick', <>
            <h3>{t('vet.cp2.s.quick')}</h3>
            <p className="muted" style={{ fontSize: '.85rem', marginTop: '-.4rem' }}>{t('vet.cp.quickD')}</p>
            <div className="vt-lines vt-lines--edit">
              {quickShown.map((x, i) => (
                <div key={i} className={x.maybe ? 'is-maybe' : ''}>
                  <span>{x.name}</span>
                  <button type="button" className={`vt-maybe${x.maybe ? ' is-on' : ''}`} onClick={() => setC({ ...c, quick: c.quick.map((y, k) => (k === i ? { ...y, maybe: !y.maybe } : y)) })}>{t('vet.e.ifNeeded')}</button>
                  <input className="vt-inp vt-inp--price" inputMode="decimal" value={x.price} aria-label={t('vet.p.price')} onChange={(e) => setC({ ...c, quick: c.quick.map((y, k) => (k === i ? { ...y, price: e.target.value.replace(/[^\d.]/g, '') } : y)) })} />
                  <button type="button" className="icon-btn icon-btn--plain icon-btn--sm" aria-label={t('vet.e.remove')} onClick={() => setC({ ...c, quick: c.quick.filter((_, k) => k !== i) })}><Icon name="x" size="xs" /></button>
                </div>
              ))}
            </div>
            {c.quick.length > QUICK_SHOWN && <button type="button" className="link-btn" style={{ justifySelf: 'start' }} onClick={() => setAllQuick(!allQuick)}>{allQuick ? t('vet.cp2.less') : t('vet.cp2.more', { n: c.quick.length - QUICK_SHOWN })}</button>}
            <label className="vt-latefee">
              <span><b>{t('vet.cp.lateFee')}</b><small>{t('vet.cp.lateFeeD', { h: 24, max: VET_MAX_LATE_FEE })}</small></span>
              <input className="vt-inp vt-inp--price" inputMode="decimal" value={c.lateFee ?? VET_DEFAULT_LATE_FEE} aria-label={t('vet.cp.lateFee')}
                onChange={(e) => setC({ ...c, lateFee: e.target.value.replace(/[^\d]/g, '').slice(0, 3) })} />
            </label>
            <div className="vt-own">
              <input value={q.name} onChange={(e) => setQ({ ...q, name: e.target.value })} placeholder={t('vet.e.ownName')} />
              <input value={q.price} inputMode="decimal" onChange={(e) => setQ({ ...q, price: e.target.value.replace(/[^\d.,]/g, '').replace(',', '.') })} placeholder="€" />
              <button type="button" className="btn btn--soft btn--xs" disabled={!q.name.trim() || !(Number(q.price) > 0)} onClick={() => { setC({ ...c, quick: [...c.quick, { name: q.name.trim(), price: Number(q.price) }] }); setQ({ name: '', price: '' }); setAllQuick(true); }}><Icon name="plus" size="xs" /> {t('vet.e.add')}</button>
            </div>
          </>)}

          {!VET_PLANS && VET_INSURANCE && <div data-sec="ins" ref={(el) => { secRefs.current.ins = el; }} className="vt-cp__sec"><InsuranceCard /></div>}

          {/* the link and code for clients who know the clinic (moved here from the account page) */}
          <ShareCard />

          {dirty && (
            <div className="vt-cp__save" role="status">
              <Icon name="pencil" size="sm" /><span>{t('vet.cp2.unsaved')}</span>
              <button type="button" className="btn btn--line btn--sm" onClick={cancel}>{t('vet.cp2.cancel')}</button>
              <button type="button" className="btn btn--primary btn--sm" onClick={save}><Icon name="check" size="sm" /> {t('vet.save')}</button>
            </div>
          )}
        </div>

        <aside className="vt-cp__side">
          <div className="card card--line">
            <div className="vt-cp__meter">
              <span className="vt-cp__ring" style={{ '--p': `${score}%` }}><b>{score} %</b></span>
              <div><b>{score === 100 ? t('vet.cp2.scoreDone') : t('vet.cp2.score', { n: score })}</b><small className="muted">{t('vet.cp2.scoreD')}</small></div>
            </div>
            {todo.length > 0 && (
              <div className="vt-cp__todo">
                {todo.map(([k, , s]) => <button key={k} type="button" onClick={() => go(s)}><Icon name="circle-plus" size="sm" /> {t('vet.cp2.t.' + k, { n: Math.max(0, 5 - c.photos.length) })}</button>)}
              </div>
            )}
          </div>
          <p className="vt-m2-lbl">{t('vet.cp2.preview')}</p>
          <div className="card card--line vt-cp__pc">
            <div className="vt-cp__pc-ph">
              {c.cover ? <img src={c.cover} alt="" /> : c.photos[0] ? <img src={c.photos[0]} alt="" /> : null}
              <span className="vt-cp__pc-logo">{c.logo ? <img src={c.logo} alt="" /> : initials}</span>
            </div>
            <div className="vt-cp__pc-bd">
              <h4>{a.business || '—'}</h4>
              <p className="muted vt-cp__pc-line"><Icon name="map-pin" size="xs" /> {[a.addr, a.city].filter(Boolean).join(', ') || '—'}</p>
              <p className="vt-cp__pc-line">
                <span className={openNow ? 'vt-cp__open' : 'muted'}>● {openNow ? t('vet.cp2.openTill', { time: h.to }) : t('vet.cp2.closed')}</span>
                <span className="muted"> · {d.rated?.rating != null ? `★ ${f.num(d.rated.rating)} (${d.rated.count})` : t('vet.cp2.new')}</span>
              </p>
              {(c.skills || []).length > 0 && (
                <div className="vt-row" style={{ flexWrap: 'wrap', gap: '.3rem' }}>
                  {c.skills.slice(0, 3).map((k) => <span key={k} className="pill pill--muted">{skillName(k)}</span>)}
                  {c.skills.length > 3 && <span className="pill pill--muted">+{c.skills.length - 3}</span>}
                </div>
              )}
              {c.about && <p className="muted vt-cp__pc-about">{c.about}</p>}
              <span className="btn btn--primary btn--sm vt-cp__pc-cta" aria-hidden="true"><Icon name="stethoscope" size="xs" /> {t('vet.o.describe')}</span>
            </div>
          </div>
        </aside>
      </div>
    </section>
  );
}
