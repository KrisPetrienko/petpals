import { useEffect, useRef, useState } from 'react';
import Icon from '../../../components/Icon.jsx';
import { readImages, speciesName } from '../../../lib/utils.js';
import { SPECIES } from '../data.js';
import { useDash, useFmt } from '../shared.jsx';

export default function Pets() {
  const { t } = useFmt();
  const d = useDash();
  const listRef = useRef(null);

  // Scroll to a pet requested by the global search or a click on the pet in Overview, and flash its card
  useEffect(() => {
    if (!d.scrollPet) return;
    const el = listRef.current?.children[d.scrollPet.i];
    setTimeout(() => {
      el?.scrollIntoView({ behavior: 'smooth', block: 'start' });
      el?.classList.remove('is-flash'); void el?.offsetWidth; el?.classList.add('is-flash');
      setTimeout(() => el?.classList.remove('is-flash'), 1800);
    }, 50);
    d.setScrollPet(null);
  }, [d.scrollPet]); // eslint-disable-line react-hooks/exhaustive-deps

  return (
    <section className="dash-view">
      <div className="dash-head">
        <div><h1 className="dash-h1">{t('dash.nav.pets')}</h1><p className="dash-lead">{t('dash.pets.lead')}</p></div>
        <button type="button" className="btn btn--primary btn--lg" onClick={() => d.openModal('pet')}><Icon name="plus" size="sm" /> <span>{t('dash.addPet')}</span></button>
      </div>
      <div className="dash-list" style={{ gap: '1.25rem' }} ref={listRef}>
        {d.pets.map((p, i) => <PetFull key={i} p={p} i={i} />)}
      </div>
    </section>
  );
}

function PetFull({ p, i }) {
  const f = useFmt();
  const d = useDash();
  const { t } = f;
  const [main, setMain] = useState(0);

  const facts = [
    ['dash.age', f.petAge(p) || '—', p.birth ? f.longDate(p.birth) : null],
    ['dash.weight', p.weight != null ? t('dash.kg', { n: f.num(p.weight) }) : '—'],
    ['dash.sex', t('dash.' + p.sex)],
    ['dash.neutered', t('dash.' + p.neut)],
  ];
  const notes = [
    ['heart-pulse', 'dash.health', [(p.healthTags || []).map((k) => t('dash.health.' + k)).join(', '), p.health].filter(Boolean).join(' — ')],
    ['utensils', 'dash.care', [[...(p.feedTags || []).map((k) => t('dash.feed.' + k)), p.feedTags?.length && p.feedTimes ? t('dash.feed.times', { n: p.feedTimes }) : null].filter(Boolean).join(', '), p.care].filter(Boolean).join(' — ')],
    ['stethoscope', 'dash.vet', p.vet], ['syringe', 'dash.lastVacc', p.vacc ? f.longDate(p.vacc) : ''],
  ];

  function addPhotos(e) {
    readImages(e.target.files, 6 - p.photos.length).then((urls) => {
      if (!urls.length) return;
      d.addPetPhotos(i, urls);
      d.toast(t('dash.toast.photosAdded', { name: p.name, n: urls.length }));
    });
    e.target.value = '';
  }

  return (
    <article className="card card--line dash-petfull">
      <div>
        <img className="dash-photo" src={p.photos[main] || p.photos[0]} alt={p.name} />
        <div className="dash-gallery">
          {p.photos.map((ph, j) => (
            <button key={j} type="button" aria-current={j === main} aria-label={String(j + 1)} onClick={() => setMain(j)}>
              <img src={ph} alt="" loading="lazy" />
            </button>
          ))}
          {p.photos.length < 6 && (
            <label title={t('dash.addPhotos')} aria-label={t('dash.addPhotos')}>
              <Icon name="plus" /><input type="file" accept="image/*" multiple hidden onChange={addPhotos} />
            </label>
          )}
        </div>
      </div>
      <div style={{ minWidth: 0 }}>
        <div className="dash-petfull__head">
          <div><h2>{p.name} {SPECIES[p.species]}</h2><p className="muted" style={{ fontSize: '.875rem' }}>{speciesName(t, p)} · {p.breed || '—'}</p></div>
          <div style={{ display: 'flex', gap: '.5rem' }}>
            <button type="button" className="btn btn--soft btn--xs" onClick={() => { d.setReqPet(p.name); d.go('requests'); }}>
              <Icon name="calendar-plus" size="xs" /> {t('dash.bookCare')}
            </button>
            <button type="button" className="icon-btn" aria-label={t('dash.edit')} title={t('dash.edit')} onClick={() => d.openEditPet(i)}><Icon name="pencil" size="sm" /></button>
            <button type="button" className="icon-btn icon-btn--danger" aria-label={t('dash.delPet.btn')} title={t('dash.delPet.btn')} onClick={() => d.openDeletePet(i)}><Icon name="trash-2" size="sm" /></button>
          </div>
        </div>
        <div className="dash-facts">{facts.map(([k, v, sub]) => <div key={k}><small>{t(k)}</small><b>{v}</b>{sub && <small className="dash-facts__sub">{sub}</small>}</div>)}</div>
        <div className="dash-tags">
          {p.traits.length
            ? p.traits.map((k) => <span key={k} className="pill pill--accent">{t('dash.trait.' + k)}</span>)
            : <span className="muted" style={{ fontSize: '.875rem' }}>{t('dash.noTraits')}</span>}
        </div>
        <div className="dash-notes">
          {notes.map(([ic, k, v]) => <div key={k}><b><Icon name={ic} size="sm" /> {t(k)}</b><p>{v || '—'}</p></div>)}
        </div>
      </div>
    </article>
  );
}
