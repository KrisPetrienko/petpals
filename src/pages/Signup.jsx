/* Sign-up: step 1 role → step 2 details → done.
   Registration is mocked: replace `fakeSignup` with a real API call when the backend exists. */
import { useEffect, useRef, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { useI18n, useMeta } from '../i18n/I18nProvider.jsx';
import { useToast } from '../components/Toast.jsx';
import Icon from '../components/Icon.jsx';
import { AuthFoot, AuthTop, PassToggle, SocialButtons } from '../components/AuthParts.jsx';
import { flagError, isEmail, isPhone, phoneInput } from '../lib/utils.js';
import { saveCompany, validYTunnus } from '../lib/company.js';
import { peekAfterAuth } from '../lib/pros.js';
import { marketOf } from '../lib/markets.js';
import { CountrySelect } from '../components/PlacePickers.jsx';
import '../styles/login.css';
import '../styles/signup.css';
import { HOME_OF, signUp } from '../lib/users.js';
import { clearRef, inviterByCode, pendingRef, shortName } from '../lib/referrals.js';
import { SPECIES_PLACEHOLDER } from './dashboard/data.js';

/* Per-role texts are translation keys: '<role>.pill', '<role>.title', '<role>.lead', '<role>.done', '<role>.cta' */
const ROLE = { owner: { icon: 'heart' }, provider: { icon: 'briefcase' } }; // step 1: an owner, or somebody who offers services
const SERVICES = [
  ['walking', 'footprints'], ['sitting', 'home'], ['boarding', 'bed-double'], ['grooming', 'scissors'], ['training', 'graduation-cap'],
  ['vet', 'stethoscope'],
];
/* What you offer = the account's role: it decides your dashboard and which services you can tick */
export const PRO_KINDS = {
  sitter: { icon: 'footprints', services: ['walking', 'sitting', 'boarding'], preselect: ['walking'] },
  groomer: { icon: 'scissors', services: ['grooming'], preselect: ['grooming'] },
  trainer: { icon: 'graduation-cap', services: ['training'], preselect: ['training'] },
  vet: { icon: 'stethoscope', services: ['vet'], preselect: ['vet'] },
};
/* ?role=owner | provider | sitter | groomer | trainer | vet  (also ?role=provider&kind=groomer) */
function parsePreset(params) {
  const r = params.get('role');
  const k = params.get('kind');
  if (r === 'owner') return { role: 'owner', kind: null };
  if (PRO_KINDS[r]) return { role: 'provider', kind: r };
  if (r === 'provider') return { role: 'provider', kind: PRO_KINDS[k] ? k : null };
  return { role: null, kind: null };
}
/* The ticket on the right: the dashboard this account leads to, in its colour, with that dashboard's real sidebar sections
   (the same translation keys the dashboards use). `pro` = provider who hasn't picked a kind yet. */
const TICKET = {
  owner: { tint: 'var(--secondary)', icon: 'heart', panel: 'owner', nav: ['dash.nav.pets', 'dash.nav.requests', 'dash.nav.messages', 'dash.nav.payments'], list: ['paw-print', 'megaphone', 'calendar-x'] },
  pro: { tint: 'var(--primary)', icon: 'briefcase', panel: 'pro', nav: ['pro.nav.requests', 'pro.nav.calendar', 'pro.nav.messages', 'pro.nav.earnings'] },
  sitter: { tint: 'var(--primary)', icon: 'footprints', panel: 'sitter', nav: ['pro.nav.calendar', 'pro.nav.requests', 'pro.nav.care', 'pro.nav.services', 'pro.nav.earnings'], list: ['calendar-x', 'inbox', 'wallet'] },
  groomer: { tint: 'oklch(0.75 0.13 350)', icon: 'scissors', panel: 'groomer', nav: ['gr.nav.calendar', 'gr.nav.clients', 'gr.nav.prices', 'gr.nav.earnings'], list: ['clock', 'users', 'scissors'] },
  trainer: { tint: 'oklch(0.8 0.11 175)', icon: 'graduation-cap', panel: 'trainer', nav: ['tr.nav.schedule', 'tr.nav.students', 'tr.nav.programs', 'tr.nav.earnings'], list: ['calendar-days', 'graduation-cap', 'inbox'] },
  vet: { tint: 'oklch(0.72 0.14 25)', icon: 'stethoscope', panel: 'vet', nav: ['pro.nav.calendar', 'pro.nav.requests', 'pro.nav.services', 'pro.nav.earnings'], list: ['clock', 'stethoscope', 'wallet'] }, // vet clinic: the sitter dashboard without "in my care"
};
const PETS = [['dog', '🐶'], ['cat', '🐱'], ['bird', '🐦'], ['other', '🦎']]; // rabbits & co. = "other animal"
const RADII = [1, 5, 10, 25];
const METER_COLORS = ['var(--destructive)', 'oklch(0.75 0.16 70)', 'oklch(0.8 0.15 110)', 'var(--primary)'];
const METER_KEYS = ['meter.weak', 'meter.weak', 'meter.fair', 'meter.good', 'meter.strong'];
const RULES = {
  name: (v) => v.trim().length >= 2,
  email: (v) => isEmail(v),
  phone: isPhone,
  password: (v) => v.length >= 8,
  ytunnus: validYTunnus, // Finnish business ID: format + check digit (lib/company.js, the same check as My profile)
};
const fakeSignup = () => new Promise((resolve) => setTimeout(resolve, 1300));

function passScore(v) {
  let s = 0;
  if (v.length >= 8) s++;
  if (/[a-z]/.test(v) && /[A-Z]/.test(v)) s++;
  if (/\d/.test(v)) s++;
  if (/[^A-Za-z0-9]/.test(v) || v.length >= 12) s++;
  return s;
}

export default function Signup() {
  const { t, lang, locale } = useI18n();
  useMeta('meta.signup.title', 'meta.signup.desc');
  const toast = useToast();
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const preset = parsePreset(params);

  const [role, setRole] = useState(preset.role);
  // came through a friend's invite link (/r/<CODE>): their name and the welcome bonus (owners only)
  const [inviter] = useState(() => inviterByCode(pendingRef()));
  const refBonus = marketOf().referralBonus || 0;
  const [proKind, setProKind] = useState(preset.kind); // sitter | groomer | trainer | vet
  const [step, setStep] = useState(1); // 1 role · 2 details · 3 done
  const [kind, setKind] = useState('individual');
  const [f, setF] = useState(() => ({ company: '', firstName: '', lastName: '', email: '', phone: '', country: marketOf().country, city: '', petName: '', password: '', password2: '', ytunnus: '' })); // the market's country (Finland)
  const [radius, setRadius] = useState(5);
  const [services, setServices] = useState(preset.kind ? PRO_KINDS[preset.kind].preselect : []);
  const [pet, setPet] = useState(null);
  const [petKind, setPetKind] = useState(''); // "other animal": which one
  const [terms, setTerms] = useState(false);
  const [showPass, setShowPass] = useState(false);
  const [errors, setErrors] = useState({});
  const [loading, setLoading] = useState(false);
  const [hintOpen, setHintOpen] = useState(false);

  const refs = useRef({});
  const hideTimer = useRef();
  const fnameRef = useRef();
  const reg = (k) => (el) => { refs.current[k] = el; };

  useEffect(() => {
    const onKey = (e) => { if (e.key === 'Escape') setHintOpen(false); };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, []);
  useEffect(() => { if (step === 2) fnameRef.current?.focus({ preventScroll: true }); }, [step]);

  const openHint = () => { clearTimeout(hideTimer.current); setHintOpen(true); };
  const closeHint = (delay = 0) => { clearTimeout(hideTimer.current); hideTimer.current = setTimeout(() => setHintOpen(false), delay); };

  const set = (k) => (e) => { setF((x) => ({ ...x, [k]: e.target.value })); setErrors((x) => ({ ...x, [k]: false })); };
  const goStep = (n) => { setStep(n); window.scrollTo({ top: 0, behavior: 'smooth' }); };
  // The account's role: what was picked in step 1
  const sessionRole = () => (role === 'provider' ? proKind : 'owner');
  function pickKind(k) {
    setProKind(k);
    setServices(PRO_KINDS[k].preselect);
    setErrors((x) => ({ ...x, services: false }));
  }

  // Which fields are validated depends on role / kind (hidden ones are skipped)
  function fieldsToCheck() {
    const list = [['firstName', 'name'], ['lastName', 'name'], ['email', 'email'], ['phone', 'phone'], ['country', 'name'], ['city', 'name'], ['password', 'password']];
    if (role === 'provider' && kind === 'business') list.unshift(['company', 'name']);
    if (role === 'provider' && kind === 'business' && f.country === 'FI') list.splice(1, 0, ['ytunnus', 'ytunnus']); // Finnish companies: Y-tunnus
    return list;
  }

  async function onSubmit(e) {
    e.preventDefault();
    const errs = {};
    let first = null;
    fieldsToCheck().forEach(([k, rule]) => {
      if (!RULES[rule](f[k])) { errs[k] = true; flagError(refs.current[k]); first = first || k; }
    });
    if (f.password2 !== f.password || !f.password2) { errs.password2 = true; flagError(refs.current.password2); first = first || 'password2'; } // typed twice, must match
    if (role === 'provider' && !services.length) { errs.services = true; flagError(refs.current.services); first = first || 'services'; }
    if (!terms) { errs.terms = true; flagError(refs.current.terms); first = first || 'terms'; }
    setErrors(errs);
    if (first) {
      const el = refs.current[first];
      const focusable = el?.querySelector('input, select, button') || el;
      el?.scrollIntoView({ behavior: 'smooth', block: 'center' });
      focusable?.focus({ preventScroll: true });
      return;
    }

    const payload = { ...f, role, lang, terms };
    if (role === 'provider') {
      Object.assign(payload, { kind, role: sessionRole(), radiusKm: radius, services });
      if (kind !== 'business') delete payload.company;
      delete payload.petName;
    } else {
      Object.assign(payload, { petType: pet });
      delete payload.company;
    }
    setLoading(true);
    try {
      await fakeSignup(payload);
      // A real account in this browser (lib/users.js): it can sign in later and interact with every other account
      const user = signUp({
        email: f.email.trim(), password: f.password, role: sessionRole(),
        profile: { first: f.firstName.trim(), last: f.lastName.trim(), email: f.email.trim(), phone: f.phone.trim(), country: f.country, city: f.city.trim(),
          ...(role === 'provider' && kind === 'business' && f.company.trim() ? { business: f.company.trim() } : {}) },
        services: role === 'provider' ? services : [],
        radius: role === 'provider' ? radius : undefined,
        ...(inviter && role !== 'provider' ? { refBy: inviter.id } : {}),
        pets: role !== 'provider' && f.petName?.trim() ? [{ name: f.petName.trim(), species: pet || 'dog', ...(pet === 'other' && petKind.trim() ? { kind: petKind.trim() } : {}), breed: '', birth: null, weight: null, sex: 'female', neut: 'yes', photos: [SPECIES_PLACEHOLDER[pet] || SPECIES_PLACEHOLDER.dog], traits: [], health: '', care: '', vet: '', vacc: '' }] : [],
      });
      if (!user) { setLoading(false); setErrors((x) => ({ ...x, email: true })); toast(t('su.emailTaken')); goStep(2); return; }
      if (user.refBy) clearRef();
      // individual or business: My profile → "Business & taxes" starts with this choice (the Y-tunnus is asked only in Finland)
      if (role === 'provider') saveCompany(user.id, { entity: kind === 'business' ? 'company' : 'private', ytunnus: kind === 'business' && f.country === 'FI' ? f.ytunnus : '' });
      // straight to the profile page of the new cabinet (a clinic: its clinic profile) — the first thing to fill in
      toast(t('su.toProfile', { email: f.email.trim() }));
      navigate(sessionRole() === 'vet' ? '/vet/clinic' : HOME_OF[sessionRole()] + '/profile', { replace: true });
    } catch (_) {
      setLoading(false);
      toast(t('su.error'));
    }
  }

  const score = passScore(f.password);
  const fieldCls = (k) => `field${errors[k] ? ' is-error' : ''}`;
  const social = (p) => toast(t('su.soon', { p }));
  const tkKey = role === 'provider' ? proKind || 'pro' : 'owner';
  const tk = TICKET[tkKey];
  const cap = (s) => s.charAt(0).toLocaleUpperCase(locale) + s.slice(1);

  return (
    <div className="auth">
      <main className="auth__main">
        <AuthTop />

        <div className="auth__center">
          <div className="auth__view auth__view--wide">
            <ol className="stepper" data-step={step} aria-label={t('su.progress')}>
              {[1, 2].map((i) => (
                <StepItem key={i} i={i} step={step} label={t('su.step' + i)} line={i === 1} />
              ))}
            </ol>

            {step === 1 && (
              <section className="stagger" aria-labelledby="roleTitle">
                <h1 id="roleTitle" className="auth__title">{t('su.title')}</h1>
                <p className="auth__lead">{t('su.lead')}</p>
                {inviter && refBonus > 0 && <RefNote name={shortName(inviter.id)} amount={refBonus} provider={role === 'provider'} />}

                <div className="role-cards" role="radiogroup" aria-label={t('su.accountType')}>
                  <button type="button" className="role-card" role="radio" aria-checked={role === 'owner'} onClick={() => setRole('owner')}>
                    <span className="role-card__check"><Icon name="check" size="xs" /></span>
                    <span className="tile tile--secondary"><Icon name="heart" size="lg" /></span>
                    <h3>{t('su.owner.t')}</h3>
                    <p>{t('su.owner.d')}</p>
                  </button>

                  <div className="role-card-wrap">
                    <div id="providerHint" className={`role-hint${hintOpen ? ' is-open' : ''}`} role="tooltip"
                      onMouseEnter={openHint} onMouseLeave={() => closeHint(150)}>
                      <span className="tile tile--accent role-hint__icon"><Icon name="footprints" /></span>
                      <div className="role-hint__body">
                        <p className="role-hint__title">{t('su.hint.t')}</p>
                        <p className="role-hint__text" dangerouslySetInnerHTML={{ __html: t('su.hint.d') }} />
                      </div>
                    </div>
                    <button type="button" className="role-card" role="radio" aria-checked={role === 'provider'} aria-describedby="providerHint"
                      onClick={() => setRole('provider')} onMouseEnter={openHint} onMouseLeave={() => closeHint(150)}
                      onFocus={openHint} onBlur={() => closeHint()}>
                      <span className="role-card__check"><Icon name="check" size="xs" /></span>
                      <span className="tile tile--accent"><Icon name="briefcase" size="lg" /></span>
                      <h3>{t('su.provider.t')}</h3>
                      <p>{t('su.provider.d')}</p>
                    </button>
                  </div>
                </div>

                {/* Provider: which kind (decides the dashboard you get) */}
                {role === 'provider' && (
                  <div className="kind-pick">
                    <p className="group-label">{t('su.kind')}</p>
                    <div className="kind-cards" role="radiogroup" aria-label={t('su.kind')}>
                      {Object.entries(PRO_KINDS).map(([k, v]) => (
                        <button key={k} type="button" className="kind-card" role="radio" aria-checked={proKind === k} onClick={() => pickKind(k)} style={{ '--k': TICKET[k].tint }}>
                          <span className="tile tile--sm tile--muted"><Icon name={v.icon} /></span>
                          <span><b>{t(`su.kind.${k}.t`)}</b><small>{t(`su.kind.${k}.d`)}</small></span>
                          <span className="role-card__check"><Icon name="check" size="xs" /></span>
                        </button>
                      ))}
                    </div>                  </div>
                )}

                <button type="button" className="btn btn--primary btn--block auth-form__submit" disabled={!role || (role === 'provider' && !proKind)} onClick={() => goStep(2)}>
                  <span>{t('su.continue')}</span> <Icon name="arrow-right" />
                </button>

                <div className="divider divider--spaced">{t('su.orWith')}</div>
                <SocialButtons onClick={social} />
                <p className="auth__alt"><span>{t('su.have')}</span> <Link to="/login" className="link">{t('su.login')}</Link></p>
              </section>
            )}

            {step === 2 && role && (
              <section aria-labelledby="detailsTitle">
                <div className="details__bar">
                  <button type="button" className="auth__back" onClick={() => goStep(1)}><Icon name="arrow-left" size="sm" /> <span>{t('su.changeRole')}</span></button>
                  <span className="pill pill--accent">
                    <Icon name={role === 'provider' && proKind ? PRO_KINDS[proKind].icon : ROLE[role].icon} size="xs" />
                    <span>{role === 'provider' && proKind ? t(`su.kind.${proKind}.t`) : t(role + '.pill')}</span>
                  </span>
                </div>
                <h1 id="detailsTitle" className="auth__title">{t(role + '.title')}</h1>
                <p className="auth__lead">{t(role + '.lead')}</p>
                {inviter && refBonus > 0 && role !== 'provider' && <RefNote name={shortName(inviter.id)} amount={refBonus} />}

                <form className="auth-form stagger" data-role={role} data-kind={kind} noValidate onSubmit={onSubmit}>
                  <div className="for-provider">
                    <div className="seg" data-v={kind === 'business' ? 1 : 0} style={{ marginBottom: 0 }} aria-label={t('su.providerType')}>
                      <span className="seg__thumb" />
                      <button type="button" aria-pressed={kind === 'individual'} onClick={() => setKind('individual')}><Icon name="user" size="sm" /> <span>{t('su.individual')}</span></button>
                      <button type="button" aria-pressed={kind === 'business'} onClick={() => setKind('business')}><Icon name="building-2" size="sm" /> <span>{t('su.business')}</span></button>
                    </div>
                  </div>

                  <div className="for-business su-stack">
                    <div className={fieldCls('company')} ref={reg('company')}>
                      <Icon name="building-2" />
                      <div className="field__body"><label htmlFor="company">{t('su.company')}</label><input id="company" placeholder={t('su.companyPh')} autoComplete="organization" value={f.company} onChange={set('company')} aria-invalid={errors.company || undefined} /></div>
                    </div>
                    {f.country === 'FI' && (
                      <div className={fieldCls('ytunnus')} ref={reg('ytunnus')}>
                        <Icon name="badge-check" />
                        <div className="field__body"><label htmlFor="ytunnus">{t('su.ytunnus')}</label><input id="ytunnus" placeholder="1234567-1" inputMode="numeric" maxLength={10} value={f.ytunnus} onChange={(e) => set('ytunnus')({ target: { value: e.target.value.replace(/[^\d\s-]/g, '') } })} aria-invalid={errors.ytunnus || undefined} /></div>
                      </div>
                    )}
                    {errors.ytunnus && <p className="field-msg">{t('su.ytunnusErr')}</p>}
                  </div>

                  <div className="grid-2">
                    <div className={fieldCls('firstName')} ref={reg('firstName')}>
                      <Icon name="user" />
                      <div className="field__body"><label htmlFor="fname">{t('su.fname')}</label><input id="fname" ref={fnameRef} placeholder="Aino" autoComplete="given-name" value={f.firstName} onChange={set('firstName')} aria-invalid={errors.firstName || undefined} /></div>
                    </div>
                    <div className={fieldCls('lastName')} ref={reg('lastName')}>
                      <div className="field__body"><label htmlFor="lname">{t('su.lname')}</label><input id="lname" placeholder="Virtanen" autoComplete="family-name" value={f.lastName} onChange={set('lastName')} aria-invalid={errors.lastName || undefined} /></div>
                    </div>
                  </div>

                  <div className="grid-2">
                    <div>
                      <div className={fieldCls('email')} ref={reg('email')}>
                        <Icon name="mail" />
                        <div className="field__body"><label htmlFor="email">{t('auth.email')}</label><input id="email" type="email" placeholder="you@example.com" autoComplete="email" value={f.email} onChange={set('email')} aria-invalid={errors.email || undefined} /></div>
                      </div>
                      {errors.email && <p className="field-msg">{t('auth.emailErr')}</p>}
                    </div>
                    <div>
                      <div className={fieldCls('phone')} ref={reg('phone')}>
                        <Icon name="phone" />
                        <div className="field__body"><label htmlFor="phone">{t('su.phone')}</label><input id="phone" type="tel" inputMode="tel" placeholder="+358 40 123 4567" autoComplete="tel" value={f.phone}
                          onChange={(e) => set('phone')({ target: { value: phoneInput(e.target.value) } })} aria-invalid={errors.phone || undefined} /></div>
                      </div>
                      {errors.phone && <p className="field-msg">{t('val.phone')}</p>}
                    </div>
                  </div>

                  <CountrySelect id="country" value={f.country} error={errors.country} fieldRef={reg('country')}
                    onChange={(c) => { setF((x) => ({ ...x, country: c })); setErrors((x) => ({ ...x, country: false })); }} />

                  <div className={fieldCls('city')} ref={reg('city')}>
                    <Icon name="map-pin" />
                    <div className="field__body"><label htmlFor="city">{t('su.city')}</label><input id="city" placeholder="Helsinki" autoComplete="address-level2" value={f.city} onChange={set('city')} aria-invalid={errors.city || undefined} /></div>
                  </div>

                  <div className="for-provider">
                    <p className="group-label">{t('su.radius')}</p>
                    <div className="chips chips--form">
                      {RADII.map((r) => <button key={r} type="button" className="chip" aria-pressed={radius === r} onClick={() => setRadius(r)}>{t('unit.km', { km: r })}</button>)}
                    </div>
                  </div>
                  <div className="for-provider">
                    <p className={`group-label${errors.services ? ' is-error' : ''}`} ref={reg('services')}>
                      <span>{t('su.services')}</span><span className="optional">{services.length ? t('su.selected', { n: services.length }) : t('su.pickOne')}</span>
                    </p>
                    <div className="chips chips--form">
                      {SERVICES.filter(([v]) => !proKind || PRO_KINDS[proKind].services.includes(v)).map(([v, ic]) => (
                        <button key={v} type="button" className="chip" aria-pressed={services.includes(v)}
                          onClick={() => { setServices((s) => (s.includes(v) ? s.filter((x) => x !== v) : [...s, v])); setErrors((x) => ({ ...x, services: false })); }}>
                          <Icon name={ic} size="xs" /> <span>{t('chip.svc.' + v)}</span>
                        </button>
                      ))}
                    </div>
                  </div>

                  <div className="for-owner">
                    <p className="group-label"><span>{t('su.pet')}</span><span className="optional">{t('su.optional')}</span></p>
                    <div className="chips chips--form">
                      {PETS.map(([v, emoji]) => (
                        <button key={v} type="button" className="chip" aria-pressed={pet === v} onClick={() => setPet((p) => (p === v ? null : v))}>{emoji} <span>{t('pet.' + v)}</span></button>
                      ))}
                    </div>
                    {pet === 'other' && <div className="field kind-field"><Icon name="paw-print" /><div className="field__body"><label>{t('pet.kind')}</label><input autoComplete="off" placeholder={t('pet.kindPh')} value={petKind} onChange={(e) => setPetKind(e.target.value)} /></div></div>}
                    <div className="field">
                      <Icon name="paw-print" />
                      <div className="field__body"><label htmlFor="petname"><span>{t('su.petName')}</span> <span className="optional">{t('su.optional')}</span></label><input id="petname" placeholder="Mochi" value={f.petName} onChange={set('petName')} /></div>
                    </div>
                  </div>

                  <div>
                    <div className={fieldCls('password')} ref={reg('password')}>
                      <Icon name="lock" />
                      <div className="field__body"><label htmlFor="pass">{t('auth.password')}</label><input id="pass" type={showPass ? 'text' : 'password'} placeholder={t('su.passPh')} autoComplete="new-password" value={f.password} onChange={set('password')} aria-invalid={errors.password || undefined} /></div>
                      <PassToggle visible={showPass} onToggle={() => setShowPass((v) => !v)} />
                    </div>
                    <div className="meter-row">
                      <div className="meter" aria-hidden="true">
                        {[0, 1, 2, 3].map((i) => <span key={i} style={{ background: i < score ? METER_COLORS[score - 1] : undefined }} />)}
                      </div>
                      <span className="meter-row__label" aria-live="polite">{f.password ? t(METER_KEYS[score]) : '—'}</span>
                    </div>
                  </div>

                  {/* the password once more, so a typo doesn't lock the person out */}
                  <div>
                    <div className={fieldCls('password2')} ref={reg('password2')}>
                      <Icon name="lock" />
                      <div className="field__body"><label htmlFor="pass2">{t('su.pass2')}</label><input id="pass2" type={showPass ? 'text' : 'password'} placeholder={t('su.pass2Ph')} autoComplete="new-password" value={f.password2} onChange={set('password2')} aria-invalid={errors.password2 || undefined} /></div>
                      {f.password2 && f.password2 === f.password && <Icon name="check" className="field__ok" />}
                    </div>
                    {errors.password2 && <p className="field-msg">{t('acc.pw.errMatch')}</p>}
                  </div>

                  <div className="checks">
                    <label className={errors.terms ? 'is-error' : ''} ref={reg('terms')}>
                      <input type="checkbox" checked={terms} onChange={(e) => { setTerms(e.target.checked); setErrors((x) => ({ ...x, terms: false })); }} />{' '}
                      <span dangerouslySetInnerHTML={{ __html: t('su.agree') }} />
                    </label>
                  </div>

                  <button type="submit" className="btn btn--primary auth-form__submit" disabled={loading}>
                    <span>{t(loading ? 'su.creating' : 'su.create')}</span>
                    <Icon name={loading ? 'loader-2' : 'arrow-right'} className={loading ? 'spin' : ''} />
                  </button>
                </form>
              </section>
            )}

            {step === 3 && role && (
              <section className="auth__view--center stagger" role="status">
                <span className="done-icon"><Icon name="party-popper" /></span>
                <h1 className="auth__title">{t('done.title')}</h1>
                <p className="auth__lead">{t(role + '.done')}</p>
                <Link to={(sessionRole() === 'owner' && peekAfterAuth()) || HOME_OF[sessionRole()]} className="btn btn--primary auth-form__submit"><span>{t(role + '.cta')}</span> <Icon name="arrow-right" /></Link>
                <p className="auth__alt" style={{ marginTop: '1.25rem' }}><span>{t('done.sent1')}</span><b style={{ color: 'var(--foreground)' }}>{f.email.trim()}</b><span>{t('done.sent2')}</span></p>
              </section>
            )}
          </div>
        </div>

        <AuthFoot />
      </main>

      {/* Right side (sticky, see login.css .showcase): a ticket to the dashboard this account leads to */}
      <aside className="auth__aside" aria-hidden="true">
        <div className="showcase tk-show" style={{ '--tint': tk.tint }}>
          <span className="showcase__live glass"><Icon name={tk.icon} size="xs" style={{ color: 'var(--tint)' }} /> <span>{t('tk.tag')}</span></span>

          <div className="tk" key={tkKey}>
            <div className="tk__main">
              <div className="tk__head"><span>PetPals · Boarding pass</span><b>PP {new Date().getFullYear()}</b></div>
              <div className="tk__route">
                <div className="tk__pt"><small>{t('tk.from')}</small><b>{f.firstName.trim() || t('tk.you')}</b></div>
                <div className="tk__path"><Icon name="paw-print" size="sm" /></div>
                <div className="tk__pt tk__pt--to"><small>{t('tk.to')}</small><b>{cap(t('su.panel.' + tk.panel))}</b></div>
              </div>
              <div className="tk__foot">
                <small>{t('tk.sections')}</small>
                <div className="tk__chips">{tk.nav.map((k) => <span key={k}>{t(k)}</span>)}</div>
              </div>
            </div>
            <div className="tk__stub"><Icon name={tk.icon} /><span className="tk__bars" /><small>ADMIT ONE</small></div>
          </div>

          {/* what this dashboard is for (a provider who hasn't picked a kind yet: the general provider lines) */}
          <div className="tk-copy" key={tkKey + '-copy'}>
            <h2 className="showcase__title">
              <span className="showcase__title-a">{t(tkKey === 'pro' ? 'scP.t1' : `tk.${tkKey}.t1`)}</span><br />
              <span>{t(tkKey === 'pro' ? 'scP.t2' : `tk.${tkKey}.t2`)}</span>
            </h2>
            <ul className="showcase__list tk-list">
              {(tkKey === 'pro' ? [['sliders-horizontal', t('scP.l1')]] : tk.list.map((ic, i) => [ic, t(`tk.${tkKey}.l${i + 1}`)])).map(([ic, s]) => (
                <li key={s}><span className="tk-list__ic"><Icon name={ic} size="sm" /></span> <span>{s}</span></li>
              ))}
            </ul>
          </div>
        </div>
      </aside>
    </div>
  );
}

function StepItem({ i, step, label, line }) {
  const cls = ['stepper__step', step === i && 'is-current', step > i && 'is-done'].filter(Boolean).join(' ');
  return (
    <>
      <li className={cls} aria-current={step === i ? 'step' : undefined}>
        <span className="stepper__dot">{step > i ? <Icon name="check" size="xs" /> : i}</span> <span>{label}</span>
      </li>
      {line && <li className="stepper__line" aria-hidden="true" />}
    </>
  );
}

/* "Anna K. invited you — €10 after sign-up" (the welcome bonus is for owners) */
function RefNote({ name, amount, provider = false }) {
  const { t, locale } = useI18n();
  const p = new Intl.NumberFormat(locale, { style: 'currency', currency: marketOf().currency, maximumFractionDigits: 0 }).format(amount);
  return <p className="auth__note ref-note"><Icon name="party-popper" size="sm" /> <span>{t(provider ? 'ref.su.pro' : 'ref.su.owner', { name, amount: p })}</span></p>;
}
