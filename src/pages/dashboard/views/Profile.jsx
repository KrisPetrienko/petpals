import { useRef, useState } from 'react';
import Icon from '../../../components/Icon.jsx';
import Modal from '../../../components/Modal.jsx';
import { CityPicker, CountrySelect } from '../../../components/PlacePickers.jsx';
import { parsePlace, useCities } from '../../../lib/places.js';
import { formPlace, isExact, placeOnMap } from '../../../lib/geo.js';
import AddressPicker from '../../../components/AddressPicker.jsx';
import { flagError, isBirthDate, isEmail, isPhone, isZipFI, ls, optional, phoneInput, readImages, ymd } from '../../../lib/utils.js';
import { userKey } from '../../../lib/users.js';
import { useDash, useFmt } from '../shared.jsx';
import PasswordCard from '../../account/PasswordCard.jsx';
import DeleteAccountCard from '../../account/DeleteAccountCard.jsx';

const REQUIRED = ['first', 'last', 'email', 'phone', 'addr'];
// what to write under a field that failed its check
const FIELD_MSG = { email: 'auth.emailErr', phone: 'val.phone', emPhone: 'val.phone', birth: 'val.birth' };

export default function Profile() {
  const f = useFmt();
  const { t } = f;
  const d = useDash();
  // country + city as separate fields (profiles from sign-up may have a free-text city)
  const base = formPlace({ ...d.profile, ...parsePlace(d.profile) }); // the flat in its own field, the known point on the map
  const [draft, setDraft] = useState(base);
  const [errors, setErrors] = useState({});
  const { cities, loading: citiesLoading } = useCities(draft.country);
  // notification switches, remembered per account
  const [toggles, setTogglesState] = useState(() => ({ nOffers: true, nPhotos: true, ...(ls.get(userKey(d.uid, 'notif'), {}) || {}) }));
  const setToggles = (fn) => setTogglesState((x) => { const v = typeof fn === 'function' ? fn(x) : fn; ls.set(userKey(d.uid, 'notif'), v); return v; });
  // the card shows only what is true: since when, bookings made, pets
  const BOOKED = ['confirmed', 'awaiting', 'disputed', 'completed'];
  const booked = d.requests.filter((r) => BOOKED.includes(r.status)).length;
  const since = d.memberSince ? new Intl.DateTimeFormat(f.locale, { day: 'numeric', month: 'long', year: 'numeric' }).format(new Date(d.memberSince)) : null;
  const fieldRefs = useRef({});
  const inputRefs = useRef({});
  const [revOpen, setRevOpen] = useState(false); // sitters' reviews of me

  const set = (k) => (e) => { setDraft((x) => ({ ...x, [k]: e.target.value })); setErrors((x) => ({ ...x, [k]: false })); };
  // the address picker: street / flat / postcode / point on the map (a new city or country drops the point)
  const setAddr = (patch) => { setDraft((x) => ({ ...x, ...patch })); setErrors((x) => ({ ...x, ...Object.fromEntries(Object.keys(patch).map((k) => [k, false])) })); };
  const fixCity = (c) => (c && cities.find((x) => x.localeCompare(c, undefined, { sensitivity: 'base' }) === 0)) || c;

  function onSubmit(e) {
    e.preventDefault();
    const errs = {};
    let first = null;
    const check = (k, ok) => { if (!ok) { errs[k] = true; flagError(fieldRefs.current[k]); first = first || k; } };
    REQUIRED.forEach((k) => check(k, k === 'email' ? isEmail(draft[k]) : k === 'phone' ? isPhone(draft[k]) : String(draft[k] || '').trim().length > 0));
    // optional fields: empty is fine, but what is typed must make sense
    check('emPhone', optional(isPhone)(draft.emPhone));
    check('birth', optional(isBirthDate)(draft.birth));
    if (draft.country === 'FI') check('zip', optional(isZipFI)(draft.zip));
    // city is required and must be picked from the country's list (not checked while the list is loading)
    const city = String(draft.city || '').trim();
    if (!city || (!citiesLoading && !cities.includes(city))) {
      errs.city = true; flagError(fieldRefs.current.city);
      if (!first || ['addr'].includes(first)) first = 'city';
    }
    setErrors(errs);
    if (first === 'city') { fieldRefs.current.city?.querySelector('input')?.focus(); return; }
    if (first) { inputRefs.current[first]?.focus(); return; }
    const profile = { ...draft, first: draft.first.trim(), last: draft.last.trim(), city, addr: draft.addr.trim(), unit: String(draft.unit || '').trim() };
    d.setProfile(profile);
    d.toast(t('dash.toast.profileSaved'));
    // my address on the map: the home search starts there, providers see how far my requests are
    placeOnMap(profile).then((m) => {
      if (!m) { d.toast(t('acc.addrNotFound')); return; }
      d.setProfile({ ...profile, ...m });
      setDraft((x) => (x.addr === profile.addr ? { ...x, ...m } : x));
      if (!isExact(m.precision)) d.toast(t('adr.approxSaved'));
    });
  }

  function onReset(e) {
    e.preventDefault();
    setDraft(base);
    setErrors({});
  }

  const field = (k, labelKey, { icon, type = 'text', autoComplete, cls = '' } = {}) => (
    <div className={cls || undefined}>
      <div className={`field${errors[k] ? ' is-error' : ''}`} ref={(el) => { fieldRefs.current[k] = el; }}>
        {icon && <Icon name={icon} />}
        <div className="field__body">
          <label htmlFor={'pf-' + k}>{t(labelKey)}</label>
          <input id={'pf-' + k} ref={(el) => { inputRefs.current[k] = el; }} type={type} inputMode={type === 'tel' ? 'tel' : undefined} value={draft[k] ?? ''}
            max={type === 'date' ? ymd(new Date()) : undefined} autoComplete={autoComplete} aria-invalid={errors[k] || undefined}
            onChange={type === 'tel' ? (e) => set(k)({ target: { value: phoneInput(e.target.value) } }) : set(k)} />
        </div>
      </div>
      {errors[k] && FIELD_MSG[k] && <p className="field-msg">{t(FIELD_MSG[k])}</p>}
    </div>
  );

  return (
    <section className="dash-view">
      <h1 className="dash-h1">{t('dash.nav.profile')}</h1>
      <p className="dash-lead">{t('dash.profile.lead')}</p>
      <form className="dash-profile" noValidate onSubmit={onSubmit} onReset={onReset}>
        {/* The owner's card — the same look as the pros' one (account/AccountView.jsx): cover, rounded photo with the
            camera, who they are, since when, three true numbers (pets and requests have their own sections) */}
        <aside className="card card--line acc-card">
          <div className="acc-card__cover acc-card__cover--owner" aria-hidden="true" />
          <div className="acc-card__ava">
            <img src={d.avatar} alt="" />
            <label className="acc-card__cam" title={t('dash.changePhoto')} aria-label={t('dash.changePhoto')}>
              <Icon name="camera" size="sm" />
              <input type="file" accept="image/*" hidden onChange={(e) => readImages(e.target.files, 1, 320).then(([url]) => {
                if (!url) return;
                d.setAvatar(url);
                d.toast(t('dash.toast.photo'));
              })} />
            </label>
          </div>
          <div className="acc-card__who">
            <h3>{`${d.profile.first} ${d.profile.last}`.trim()}</h3>
            <p className="acc-card__role">{[t('own.role'), d.profile.city].filter(Boolean).join(' · ')}</p>
            {since && <span className="acc-card__status"><Icon name="calendar" size="xs" />{t('dash.memberSince', { date: since })}</span>}
          </div>
          {/* what sitters wrote about me (reviews go both ways) — opens the full list */}
          <button type="button" className="acc-card__revs" onClick={() => setRevOpen(true)}>
            <span className="acc-card__revs-ico"><Icon name="star" size="sm" /></span>
            <span className="acc-card__revs-txt">
              <b>{d.myRating?.rating != null ? <>★ {f.num(d.myRating.rating)}</> : t('own.rev.title')}</b>
              <small>{d.myRating?.count ? t('own.rev.count', { n: d.myRating.count }) : t('own.rev.noneShort')}</small>
            </span>
            <Icon name="chevron-right" size="sm" />
          </button>
          <div className="acc-card__stats acc-card__stats--2">
            <div><b>{booked}</b><span>{t('dash.bookings')}</span></div>
            <div><b>{d.pets.length}</b><span>{t('dash.petsCount')}</span></div>
          </div>
        </aside>

        <div className="card card--line dash-form">
          <div>
            <h3><Icon name="user-round" size="sm" /> <span>{t('dash.personal')}</span></h3>
            <div className="dash-grid-2">
              {field('first', 'su.fname', { autoComplete: 'given-name' })}
              {field('last', 'su.lname', { autoComplete: 'family-name' })}
              {field('email', 'auth.email', { icon: 'mail', type: 'email', autoComplete: 'email' })}
              {field('phone', 'su.phone', { icon: 'phone', type: 'tel', autoComplete: 'tel' })}
              {field('birth', 'dash.birth', { icon: 'cake', type: 'date' })}
              {field('langs', 'dash.languages', { icon: 'languages' })}
            </div>
          </div>
          <div>
            <h3><Icon name="home" size="sm" /> <span>{t('dash.address')}</span></h3>
            <div className="dash-grid-2" style={{ marginBottom: '.75rem' }}>
              <CountrySelect id="pf-country" value={draft.country}
                onChange={(c) => { setDraft((x) => (c === x.country ? x : { ...x, country: c, city: !x.country ? x.city : '', geo: null, precision: null })); setErrors((x) => ({ ...x, city: false })); }} />
              <CityPicker id="pf-city" country={draft.country} value={draft.city || ''} error={errors.city}
                fieldRef={(el) => { fieldRefs.current.city = el; }}
                onChange={(v) => { setDraft((x) => (v === x.city ? x : { ...x, city: v, geo: null, precision: null })); setErrors((x) => ({ ...x, city: false })); }} />
            </div>
            <AddressPicker id="pf" value={draft} onChange={setAddr} country={draft.country} privacy="owner" fixCity={fixCity}
              errors={errors} fieldRef={(k, el) => { fieldRefs.current[k] = el; }} inputRef={(el) => { inputRefs.current.addr = el; }} />
            <div className="dash-addr" style={{ marginTop: '.75rem' }}>
              {field('access', 'dash.access', { icon: 'key-round', cls: 'dash-span-2' })}
            </div>
          </div>
          <div>
            <h3><Icon name="siren" size="sm" /> <span>{t('dash.emergency')}</span></h3>
            <div className="dash-grid-2">
              {field('emName', 'dash.emName', { icon: 'user' })}
              {field('emPhone', 'su.phone', { icon: 'phone', type: 'tel' })}
            </div>
          </div>
          <div>
            <h3><Icon name="bell-ring" size="sm" /> <span>{t('dash.notifications')}</span></h3>
            <div className="dash-toggles">
              {Object.keys(toggles).map((k) => (
                <div key={k}>
                  <span>{t('dash.' + k)}</span>
                  <button type="button" className="dash-switch" role="switch" aria-checked={toggles[k]} aria-label={t('dash.' + k)}
                    onClick={() => setToggles((x) => ({ ...x, [k]: !x[k] }))} />
                </div>
              ))}
            </div>
          </div>
          <div className="dash-form__foot">
            <button type="reset" className="btn btn--line btn--sm">{t('dash.cancel')}</button>
            <button type="submit" className="btn btn--primary btn--sm"><Icon name="check" size="sm" /> <span>{t('dash.save')}</span></button>
          </div>
        </div>
      </form>
      <div className="acc-owner-pass"><PasswordCard /><DeleteAccountCard /></div>
      <OwnerReviewsModal open={revOpen} onClose={() => setRevOpen(false)} />
    </section>
  );
}

/* What sitters wrote about me after our jobs: the rating, then every review (sitter, date, stars, the job, the text) */
function OwnerReviewsModal({ open, onClose }) {
  const f = useFmt();
  const d = useDash();
  const { t } = f;
  const list = d.myOwnerReviews || [];
  const rated = d.myRating || {};
  return (
    <Modal open={open} onClose={onClose} labelledBy="ownRevTitle" panelClass="dash-modal__panel--sm">
      <div className="dash-modal__head">
        <h2 id="ownRevTitle">{t('own.rev.title')}</h2>
        <button type="button" className="icon-btn icon-btn--plain" data-close aria-label={t('dash.close')}><Icon name="x" /></button>
      </div>
      <div className="dash-modal__body own-revs">
        <div className="own-revs__sum">
          <b>{rated.rating != null ? f.num(rated.rating) : '—'}</b>
          <span><i>{'★'.repeat(Math.round(rated.rating || 0))}</i><i className="is-off">{'★'.repeat(5 - Math.round(rated.rating || 0))}</i></span>
          <small>{rated.count ? t('own.rev.count', { n: rated.count }) : t('own.rev.noneShort')}</small>
        </div>
        {list.length ? (
          <ul className="own-revs__list">
            {list.map((r) => (
              <li key={r.id}>
                <div className="own-revs__head">
                  {r.pro.img ? <img src={r.pro.img} alt="" /> : <span className="own-revs__ava">{r.pro.name.charAt(0)}</span>}
                  <div><b>{r.pro.name}</b><small>{f.svcName(r.svc)}{r.pet ? ` · ${r.pet}` : ''} · {f.shortDate(r.date)}</small></div>
                  <span className="own-revs__stars" aria-label={`${r.rating}/5`}>{'★'.repeat(r.rating)}<i>{'★'.repeat(5 - r.rating)}</i></span>
                </div>
                {r.text && <p>{r.text}</p>}
              </li>
            ))}
          </ul>
        ) : (
          <p className="own-revs__empty"><Icon name="message-circle" size="sm" /> {t('own.rev.none')}</p>
        )}
        <p className="muted own-revs__note"><Icon name="eye" size="xs" /> {t('own.rev.who')}</p>
      </div>
    </Modal>
  );
}
