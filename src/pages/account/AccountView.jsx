/* "My profile" for provider cabinets (sitter, groomer, trainer): photo, personal data, contacts,
   notification settings, password, log out. Saved per role in localStorage (see lib/account.js).
   A vet clinic (d.accountOnly) gets "Account": the contact person, company, password, notifications — the clinic's
   name, address, phone and the link for clients are in «Профиль клиники» (pages/vet/Clinic.jsx), not twice. */
import { useRef, useState } from 'react';
import Icon from '../../components/Icon.jsx';
import { CityPicker, CountrySelect } from '../../components/PlacePickers.jsx';
import { flagError, isEmail, isPhone, isZipFI, phoneInput, readImages } from '../../lib/utils.js';
import { parsePlace, useCities } from '../../lib/places.js';
import { formPlace, isExact, placeOnMap } from '../../lib/geo.js';
import AddressPicker from '../../components/AddressPicker.jsx';
import { useDash, useFmt } from '../dashboard/shared.jsx';
import PasswordCard from './PasswordCard.jsx';
import DeleteAccountCard from './DeleteAccountCard.jsx';
import CompanyCard from './CompanyCard.jsx';
import { companyOf, validYTunnus } from '../../lib/company.js';
import { proById, proLink } from '../../lib/pros.js';
import { userById } from '../../lib/users.js';

// every profile field is required ('business' only in cabinets that show it; city is checked separately)
const REQUIRED = ['first', 'last', 'business', 'email', 'phone', 'addr', 'zip', 'langs'];
const NOTIF = ['email', 'sms', 'push', 'news'];
// what to write under a field that failed its check (the others are just required)
const FIELD_MSG = { email: 'auth.emailErr', phone: 'val.phone' };

export default function AccountView({ business = false }) {
  const f = useFmt();
  const { t } = f;
  const d = useDash();
  const acc = d.account;
  // sitters pick their languages in "My listing" (provider/views/Services.jsx); groomers and trainers here
  const acct = !!d.accountOnly;
  const showLangs = !d.langsInListing && !acct;
  // old profiles keep "Brooklyn, NY" in `city` → split into country + city
  const base = formPlace({ ...acc.profile, ...parsePlace(acc.profile) }); // the flat in its own field, the known point on the map
  const [draft, setDraft] = useState(base);
  const [errors, setErrors] = useState({});
  const refs = useRef({});
  const { cities, loading: citiesLoading } = useCities(draft.country);
  const dirty = JSON.stringify(draft) !== JSON.stringify(base);

  const setVal = (k, v) => { setDraft((x) => ({ ...x, [k]: v })); setErrors((x) => ({ ...x, [k]: false })); };
  const set = (k) => (e) => setVal(k, e.target.value);
  // the address picker: street / flat / postcode / point on the map (a new city or country drops the point)
  const setAddr = (patch) => { setDraft((x) => ({ ...x, ...patch })); setErrors((x) => ({ ...x, ...Object.fromEntries(Object.keys(patch).map((k) => [k, false])) })); };
  const fixCity = (c) => (c && cities.find((x) => x.localeCompare(c, undefined, { sensitivity: 'base' }) === 0)) || c;

  function onSubmit(e) {
    e.preventDefault();
    const errs = {};
    const required = acct ? ['first', 'last', 'email', 'phone'] : REQUIRED.filter((k) => (k !== 'business' || business) && (k !== 'langs' || showLangs));
    required.forEach((k) => {
      const val = String(draft[k] || '').trim();
      const ok = k === 'email' ? isEmail(val) : k === 'phone' ? isPhone(val)
        : k === 'zip' && draft.country === 'FI' ? isZipFI(val) : val.length > 0;
      if (!ok) { errs[k] = true; flagError(refs.current[k]); }
    });
    // city is required and must be picked from the country's list (list check skipped while it is still loading)
    const city = String(draft.city || '').trim();
    if (!acct && (!city || (!citiesLoading && !cities.includes(city)))) { errs.city = true; flagError(refs.current.city); }
    setErrors(errs);
    const first = ['first', 'last', 'business', 'email', 'phone', 'city', 'addr', 'zip', 'langs'].find((k) => errs[k]);
    if (first) { refs.current[first]?.querySelector('input')?.focus(); return; }
    const { geo, geoOf, precision, ...rest } = draft; // eslint-disable-line no-unused-vars
    const profile = Object.fromEntries(Object.entries(rest).map(([k, v]) => [k, String(v ?? '').trim()]));
    acc.setProfile(profile);
    d.toast(t('dash.toast.profileSaved'));
    if (acct) return; // the clinic's address is saved in «Профиль клиники»
    // where I work, on the owners' map: the point picked / pinned in the form, else the typed address looked up
    placeOnMap({ ...profile, geo, precision }).then((m) => {
      if (!m) { d.toast(t('acc.addrNotFound')); return; }
      acc.setProfile({ ...profile, ...m });
      setDraft((x) => (x.addr === profile.addr ? { ...x, ...m } : x));
      if (!isExact(m.precision)) d.toast(t('adr.approxSaved'));
    });
  }

  const field = (k, label, { icon, type = 'text', auto, span } = {}) => (
    <div className={span ? 'dash-span-2' : undefined}>
      <div className={`field${errors[k] ? ' is-error' : ''}`} ref={(el) => { refs.current[k] = el; }}>
        {icon && <Icon name={icon} />}
        <div className="field__body">
          <label htmlFor={'ac-' + k}>{t(label)}</label>
          <input id={'ac-' + k} type={type} inputMode={type === 'tel' ? 'tel' : undefined} value={draft[k] ?? ''} autoComplete={auto} aria-invalid={errors[k] || undefined}
            onChange={type === 'tel' ? (e) => setVal(k, phoneInput(e.target.value)) : set(k)} />
        </div>
      </div>
      {errors[k] && FIELD_MSG[k] && <p className="field-msg">{t(FIELD_MSG[k])}</p>}
    </div>
  );

  const fullName = `${acc.profile.first} ${acc.profile.last}`.trim();
  const [biz, setBiz] = useState(() => companyOf(d.me?.id));
  const bizOk = biz.entity === 'company' && validYTunnus(biz.ytunnus);
  const me = proById(d.me?.id); // the directory entry: is the account verified
  const unanswered = (d.reviews || []).filter((r) => r.live && !r.reply).length;
  const created = userById(d.me?.id)?.createdAt;
  // "дек. 2026" — short enough for the card (Intl's own year format adds "г." in Russian)
  const since = created ? `${new Intl.DateTimeFormat(f.locale, { month: 'short' }).format(new Date(created))} ${new Date(created).getFullYear()}` : null;

  return (
    <section className="dash-view">
      <h1 className="dash-h1">{t(acct ? 'acc.account' : 'acc.profile')}</h1>
      <p className="dash-lead">{t(acct ? 'acc.accountLead' : 'acc.lead')}</p>
      <div className="dash-profile">
        {/* The pro's card: the same look as their public profile (cover, rounded photo) — photo change, who they are,
            only true badges ("verified" when it really is, the rating from existing reviews, "new" before the first),
            three numbers and the way to their listing / public profile. Log out is in the menu. */}
        <aside className="card card--line acc-card">
          <div className="acc-card__cover" aria-hidden="true" />
          <div className="acc-card__ava">
            <img src={acc.avatar} alt="" />
            <label className="acc-card__cam" title={t('dash.changePhoto')} aria-label={t('dash.changePhoto')}>
              <Icon name="camera" size="sm" />
              <input type="file" accept="image/*" hidden onChange={(e) => readImages(e.target.files, 1, 320).then(([url]) => {
                if (!url) return;
                acc.setAvatar(url);
                d.toast(t('dash.toast.photo'));
              })} />
            </label>
          </div>
          <div className="acc-card__who">
            <h3>{fullName}{me?.verified && <Icon name="badge-check" size="sm" className="acc-card__check" aria-label={t('card.verified')} />}</h3>
            {acc.profile.business && <p className="acc-card__biz">{acc.profile.business}</p>}
            <p className="acc-card__role">{[me ? t('prole.' + me.roleKey) : null, acc.profile.city].filter(Boolean).join(' · ')}</p>
            <span className={`acc-card__status${d.available ? ' is-on' : ''}`}><i />{t(d.available ? 'pro.avail.title' : 'pro.avail.off')}</span>
            {bizOk && <span className="acc-card__biz-id"><Icon name="building-2" size="xs" /> {t('biz.ytunnus')} {biz.ytunnus}</span>}
          </div>
          <div className="acc-card__stats">
            <div><b>{d.rated?.rating != null ? <><i className="acc-card__star">★</i> {f.num(d.rated.rating)}</> : '—'}</b><span>{d.rated?.rating != null ? t('acc.card.rating') : t('dash.pro.newRating')}</span></div>
            <div><b>{d.rated?.count || 0}</b><span>{t('acc.card.reviews')}</span></div>
            <div><b>{since || '—'}</b><span>{t('acc.card.since')}</span></div>
          </div>
          <div className="acc-card__links">
            {/* the listing owners see: a sitter's "My listing", a salon's "Salon listing" */}
            {acct && (
              <button type="button" className="acc-card__link" onClick={() => d.go('clinic')}>
                <Icon name="building-2" size="sm" /><span>{t('vet.nav.clinic')}</span><Icon name="chevron-right" size="sm" />
              </button>
            )}
            {!acct && (d.listingView || d.langsInListing) && (
              <button type="button" className="acc-card__link" onClick={() => d.go(d.listingView || 'services')}>
                <Icon name="id-card" size="sm" /><span>{t(d.listingLabel || 'pro.nav.services')}</span><Icon name="chevron-right" size="sm" />
              </button>
            )}
            {/* reviews of me: replies, rating my clients — the number = owners' reviews still without my answer */}
            {d.reviewsInProfile && (
              <button type="button" className="acc-card__link" onClick={() => d.go('reviews')}>
                <Icon name="star" size="sm" /><span>{t('pro.nav.reviews')}</span>
                {unanswered > 0 && <i className="acc-card__badge">{unanswered}</i>}
                <Icon name="chevron-right" size="sm" />
              </button>
            )}
            {me && (
              <a className="acc-card__link" href={'/?profile=' + encodeURIComponent(me.slug)} target="_blank" rel="noreferrer">
                <Icon name="external-link" size="sm" /><span>{t('acc.card.public')}</span><Icon name="chevron-right" size="sm" />
              </a>
            )}
          </div>
        </aside>

        <div className="acc-stack">
          <form className="card card--line dash-form" noValidate onSubmit={onSubmit} onReset={(e) => { e.preventDefault(); setDraft(base); setErrors({}); }}>
            <div>
              <h3><Icon name="user-round" size="sm" /> <span>{t(acct ? 'acc.contact' : 'dash.personal')}</span></h3>
              {acct && <p className="muted" style={{ fontSize: '.85rem', marginBottom: '.875rem' }}>{t('acc.contactLead')}</p>}
              <div className="dash-grid-2">
                {field('first', 'su.fname', { auto: 'given-name' })}
                {field('last', 'su.lname', { auto: 'family-name' })}
                {business && !acct && field('business', 'acc.business', { icon: 'store', span: true })}
                {field('email', 'auth.email', { icon: 'mail', type: 'email', auto: 'email' })}
                {field('phone', 'su.phone', { icon: 'phone', type: 'tel', auto: 'tel' })}
                {!acct && <>
                <CountrySelect id="ac-country" value={draft.country}
                  onChange={(c) => { setDraft((x) => (c === x.country ? x : { ...x, country: c, city: !x.country ? x.city : '', geo: null, precision: null })); setErrors((x) => ({ ...x, city: false })); }} />
                <CityPicker id="ac-city" country={draft.country} value={draft.city || ''} error={errors.city}
                  fieldRef={(el) => { refs.current.city = el; }} onChange={(v) => { if (v !== draft.city) setAddr({ city: v, geo: null, precision: null }); }} />
                {showLangs && field('langs', 'dash.languages', { icon: 'languages', span: true })}
                {/* where I work: home for sitters / trainers, the salon for groomers (shown to clients) */}
                <div className="dash-span-2">
                  <AddressPicker id="ac" value={draft} onChange={setAddr} country={draft.country} fixCity={fixCity}
                    streetLabel={business ? 'acc.salonStreet' : 'adr.street'} showUnit={!business} privacy={business ? 'biz' : 'pro'}
                    errors={errors} fieldRef={(k, el) => { refs.current[k] = el; }} />
                </div>
                </>}
              </div>
            </div>
            <div className="dash-form__foot">
              <button type="reset" className="btn btn--line btn--sm" disabled={!dirty}>{t('dash.cancel')}</button>
              <button type="submit" className="btn btn--primary btn--sm"><Icon name="check" size="sm" /> <span>{t('dash.save')}</span></button>
            </div>
          </form>

          <CompanyCard onSaved={setBiz} />

          {!acct && <ShareCard />}

          <PasswordCard />

          <div className="card card--line dash-form">
            <div>
              <h3><Icon name="bell-ring" size="sm" /> <span>{t('dash.notifications')}</span></h3>
              <div className="dash-toggles">
                {NOTIF.map((k) => (
                  <div key={k}>
                    <span>{t('acc.n.' + k)}</span>
                    <button type="button" className="dash-switch" role="switch" aria-checked={acc.notif[k]} aria-label={t('acc.n.' + k)}
                      onClick={() => { acc.setNotif({ ...acc.notif, [k]: !acc.notif[k] }); d.toast(t('acc.n.saved')); }} />
                  </div>
                ))}
              </div>
            </div>
          </div>

          {/* the end of the page: deleting the account is the last thing here, away from everyday settings */}
          <DeleteAccountCard />
        </div>
      </div>
    </section>
  );
}

/* Personal link + code: clients who know me in person find exactly me and can offer me a job directly */
export function ShareCard() {
  const { t } = useFmt();
  const d = useDash();
  const p = proById(d.me?.id);
  if (!p) return null;
  const link = proLink(p.slug);
  const copy = (text, key) => {
    const done = () => d.toast(t(key));
    if (navigator.clipboard?.writeText) navigator.clipboard.writeText(text).then(done, done); else done();
  };
  return (
    <div className="card card--line dash-form acc-share">
      <div>
        <h3><Icon name="send" size="sm" /> <span>{t('acc.share.title')}</span></h3>
        <p className="muted" style={{ fontSize: '.85rem', marginBottom: '.875rem' }}>{t('acc.share.lead')}</p>
        <div className="acc-share__row">
          <div className="acc-share__val"><small>{t('acc.share.link')}</small><code>{link}</code></div>
          <button type="button" className="btn btn--line btn--sm" onClick={() => copy(link, 'acc.share.copiedLink')}><Icon name="paperclip" size="sm" /> {t('acc.share.copy')}</button>
        </div>
        <div className="acc-share__row">
          <div className="acc-share__val"><small>{t('acc.share.code')}</small><code className="acc-share__code">{p.code}</code></div>
          <button type="button" className="btn btn--line btn--sm" onClick={() => copy(p.code, 'acc.share.copiedCode')}><Icon name="check-check" size="sm" /> {t('acc.share.copy')}</button>
        </div>
      </div>
    </div>
  );
}
