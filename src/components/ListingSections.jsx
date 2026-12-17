/* The body of a provider's public profile: services with prices, who they take, languages, about, home.
   One component for both places, so they can't drift apart:
   - the profile on the home page (Home.jsx → ProProfile), from the saved listing, prices in the display currency;
   - the "How owners see you" preview in the sitter's cabinet (provider/views/Services.jsx), live from the draft.
   props:
     svcs   [{ k, icon, name, sub?, unit?, rows?: [[min|null, amount]], priceText? }]  sub: a line under the name ("90 min")  rows: a sitter's 30 / 60 min prices;
            priceText: a ready label (groomers, trainers, vets)
     fmt    amount → text (the currency is the caller's business)
     extra  amount for every further pet (0 = none) · takes [labels] · langs [names] · about
     home   null | { type, flags: [], photos: [] }
     place  where the work is done ("At the salon · home visits up to 10 km") — groomers
     salon  null | { photos: [], works: [{ key, pet, before, after, caption }] } — a salon's photos and its before / after gallery */
import Icon from './Icon.jsx';
import { useI18n } from '../i18n/I18nProvider.jsx';

export default function ListingSections({ svcs, fmt, extra = 0, takes = [], skills = [], langs = [], about = '', home = null, place = '', salon = null, emptyKey }) {
  const { t } = useI18n();
  const durLine = (rows) => rows.map(([m, a]) => (m ? `${t('anq.minN', { n: m })} — ${fmt(a)}` : fmt(a))).join(' · ');
  return (
    <>
      <section>
        <h3 className="prof__h">{t('prof.services')}</h3>
        {svcs.length ? (
          <ul className="prof__svcs">
            {svcs.map((s) => {
              const many = s.rows && s.rows.length > 1;
              return (
                <li key={s.k}>
                  <span className="prof__svc-ico"><Icon name={s.icon || 'paw-print'} size="sm" /></span>
                  <span className="prof__svc-name">{s.name}{s.sub ? <small className="prof__svc-sub">{s.sub}</small> : s.rows?.[0]?.[0] ? <small className="prof__svc-sub">{durLine(s.rows)}</small> : null}</span>
                  <b>{s.priceText || (many ? t('price.from', { p: fmt(Math.min(...s.rows.map((r) => r[1]))) }) : fmt(s.rows[0][1]))}
                    {s.unit && <small className="prof__svc-unit"> {s.unit}</small>}</b>
                </li>
              );
            })}
          </ul>
        ) : <p className="prof__empty"><Icon name="eye-off" size="sm" /> {t(emptyKey || 'anq.noSvc')}</p>}
        {extra > 0 && svcs.length > 0 && <p className="prof__extra">{t('anq.extraLine', { p: fmt(extra) })}</p>}
      </section>

      {/* who they take, what they can do, languages — one calm list of lines instead of rows of chips */}
      {(takes.length > 0 || skills.length > 0 || langs.length > 0 || place) && (
        <ul className="prof__info">
          {place && <li><Icon name="map-pin" size="sm" /><span>{t('sal.where')}</span><b>{place}</b></li>}
          {takes.length > 0 && <li><Icon name="paw-print" size="sm" /><span>{t('prof.takes')}</span><b>{takes.join(', ')}</b></li>}
          {skills.length > 0 && <li><Icon name="heart-pulse" size="sm" /><span>{t(salon ? 'sal.skills' : 'anq.skills')}</span><b>{skills.join(', ')}</b></li>}
          {langs.length > 0 && <li><Icon name="languages" size="sm" /><span>{t('prof.langs')}</span><b>{langs.join(', ')}</b></li>}
        </ul>
      )}

      {about && (
        <section>
          <h3 className="prof__h">{t('prof.about')}</h3>
          <blockquote className="prof__about">{about}</blockquote>
        </section>
      )}

      {salon?.works?.length > 0 && (
        <section>
          <h3 className="prof__h">{t('sal.works')}<span className="prof__h-n">{salon.works.length}</span></h3>
          <ul className="prof__works">
            {salon.works.map((w) => (
              <li key={w.key}>
                <img src={w.after} alt="" loading="lazy" />
                {/* the "before" shot in the corner, when there is a different one */}
                {w.before && w.before !== w.after && <img className="prof__works-before" src={w.before} alt="" loading="lazy" title={t('gr.before')} />}
                <span><b>{w.pet}</b>{w.caption}</span>
              </li>
            ))}
          </ul>
        </section>
      )}

      {salon?.photos?.length > 0 && (
        <section>
          <h3 className="prof__h">{t('sal.photosH')}</h3>
          <div className="prof__home">{salon.photos.map((src, i) => <img key={i} src={src} alt="" loading="lazy" />)}</div>
        </section>
      )}

      {home && (home.photos.length > 0 || home.flags.length > 0) && (
        <section>
          <h3 className="prof__h">{t('prof.homeAt', { type: t('anq.homeType.' + home.type) })}</h3>
          {home.photos.length > 0 && <div className="prof__home">{home.photos.map((src, i) => <img key={i} src={src} alt="" loading="lazy" />)}</div>}
          {home.flags.length > 0 && <div className="prof__chips" style={{ marginTop: '.5rem' }}>{home.flags.map((f) => <span key={f} className="prof__chip">{t('anq.flag.' + f)}</span>)}</div>}
        </section>
      )}
    </>
  );
}

/* Owner-facing words for what a sitter takes and can do:
   takes:  "Dogs (small, medium), cats" — species in the plural, dog sizes only when not all of them
   skills: "Give medication, senior pets" (the cabinet's chips without their emoji) */
const noEmoji = (s) => s.replace(/^[^\p{L}]+/u, '');
export function takesLabels(t, { pets, otherPets = '', sizes = [], skills = [] }, allSizes = ['S', 'M', 'L']) {
  const list = (pets || ['any']).map((x, i) => {
    const name = t('anq.pets.' + x);
    const word0 = i === 0 ? name : name.toLowerCase();
    // "other animals" with the sitter's own words: "Other animals (rabbits, ferrets)"
    const word = x === 'other' && String(otherPets).trim() ? `${word0} (${String(otherPets).trim()})` : word0;
    if (x !== 'dog' || !sizes.length || sizes.length >= allSizes.length) return word;
    return `${word} (${sizes.map((s) => t('anq.size.' + s).split(' · ')[0].toLowerCase()).join(', ')})`;
  });
  const sk = skills.map((s) => noEmoji(t('anq.skill.' + s)));
  return { takes: list, skills: sk.map((s, i) => (i === 0 ? s : s.charAt(0).toLowerCase() + s.slice(1))) };
}

/* The same words for a grooming salon (lib/salonProfile.js): who it grooms ("Dogs (small, medium), cats"),
   what it is good at, where it works ("At the salon · home visits up to 10 km") */
export function salonLabels(t, s) {
  const base = takesLabels(t, { pets: s.pets, otherPets: s.otherPets, sizes: s.sizes, skills: [] }, ['S', 'M', 'L', 'XL']);
  const sk = (s.skills || []).map((k) => noEmoji(t('sal.skill.' + k)));
  return {
    takes: base.takes,
    skills: sk.map((x, i) => (i === 0 ? x : x.charAt(0).toLowerCase() + x.slice(1))),
    place: t('sal.place.' + (s.place || 'salon') + '.line', { km: s.mobileKm || 10 }),
  };
}
