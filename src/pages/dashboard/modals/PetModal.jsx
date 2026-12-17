/* Add a new pet, or edit an existing one when `editIndex` is a pet index.
   Required: name, date of birth (the age is counted from it), breed, weight, health and feeding.
   Health, feeding and character are picked from options that fit the species (petOptions.js) + free details. */
import { useEffect, useRef, useState } from 'react';
import Icon from '../../../components/Icon.jsx';
import Modal from '../../../components/Modal.jsx';
import { birthFromAge, flagError, readImages, ymd } from '../../../lib/utils.js';
import { SPECIES, SPECIES_PLACEHOLDER } from '../data.js';
import { ChipGroup, useDash, useFmt } from '../shared.jsx';
import { FEED_TIMES, FEEDING, HEALTH, TRAITS_OF } from '../petOptions.js';

const EMPTY = { name: '', kind: '', breed: '', birth: '', weight: '', sex: 'female', neut: 'yes', health: '', care: '', vet: '', vacc: '' };
const isPlaceholder = (src) => Object.values(SPECIES_PLACEHOLDER).includes(src);

export default function PetModal({ open, editIndex = null }) {
  const f = useFmt();
  const { t } = f;
  const d = useDash();
  const [form, setForm] = useState(EMPTY);
  const [species, setSpecies] = useState('dog');
  const [traits, setTraits] = useState([]);
  const [healthTags, setHealthTags] = useState([]);
  const [feedTags, setFeedTags] = useState([]);
  const [feedTimes, setFeedTimes] = useState(2);
  const [missing, setMissing] = useState(false);
  const refs = { kind: useRef(null), breed: useRef(null), birth: useRef(null), weight: useRef(null), health: useRef(null), feed: useRef(null) };
  const [photos, setPhotos] = useState([]);
  const [over, setOver] = useState(false);
  const nameField = useRef(null);
  const editing = editIndex != null && !!d.pets[editIndex];

  // Fill the form whenever the dialog opens: the pet's data when editing, empty when adding
  useEffect(() => {
    if (!open) return;
    nameField.current?.classList.remove('is-error');
    Object.values(refs).forEach((r) => r.current?.classList.remove('is-error'));
    setMissing(false);
    const p = editIndex != null ? d.pets[editIndex] : null;
    if (!p) { setForm(EMPTY); setSpecies('dog'); setTraits([]); setHealthTags([]); setFeedTags([]); setFeedTimes(2); setPhotos([]); return; }
    setHealthTags([...(p.healthTags || [])]);
    setFeedTags([...(p.feedTags || [])]);
    setFeedTimes(p.feedTimes || 2);
    const str = (v) => (v == null ? '' : String(v));
    setForm({
      name: p.name, kind: str(p.kind), breed: str(p.breed), birth: p.birth || (p.age != null && p.age !== '' ? birthFromAge(p.age) : ''), weight: str(p.weight), sex: p.sex || 'female', neut: p.neut || 'yes',
      health: str(p.health), care: str(p.care), vet: str(p.vet), vacc: str(p.vacc),
    });
    setSpecies(p.species);
    setTraits([...p.traits]);
    setPhotos(p.photos.filter((src) => !isPlaceholder(src)));
  }, [open, editIndex]); // eslint-disable-line react-hooks/exhaustive-deps

  const set = (k) => (e) => { setForm((x) => ({ ...x, [k]: e.target.value })); refs[k]?.current?.classList.remove('is-error'); setMissing(false); };
  // another species → keep only what fits it
  function pickSpecies(v) {
    setSpecies(v);
    setTraits((x) => x.filter((k) => TRAITS_OF[v].includes(k)));
    setHealthTags((x) => x.filter((k) => HEALTH[v].includes(k)));
    setFeedTags((x) => x.filter((k) => FEEDING[v].includes(k)));
  }
  // "Healthy" and the problems exclude each other
  function pickHealth(list) {
    const added = list.find((k) => !healthTags.includes(k));
    setHealthTags(added === 'healthy' ? ['healthy'] : list.filter((k) => k !== 'healthy' || !added));
    refs.health.current?.classList.remove('is-error');
    setMissing(false);
  }
  const addPhotos = (files) => readImages(files, 6 - photos.length).then((urls) => setPhotos((p) => [...p, ...urls].slice(0, 6)));
  const dragOn = (e) => { e.preventDefault(); setOver(true); };
  const dragOff = (e) => { e.preventDefault(); setOver(false); };

  function onSubmit(e) {
    e.preventDefault();
    const name = form.name.trim();
    // everything a sitter needs to know is required
    const bad = [
      !name && nameField, species === 'other' && !form.kind.trim() && refs.kind, !form.breed.trim() && refs.breed, !form.birth && refs.birth, !(Number(form.weight) > 0 && Number(form.weight) <= 150) && refs.weight,
      !healthTags.length && refs.health, !feedTags.length && refs.feed,
    ].filter(Boolean);
    if (bad.length) {
      bad.forEach((r) => flagError(r.current));
      setMissing(true);
      bad[0].current?.scrollIntoView({ behavior: 'smooth', block: 'center' });
      bad[0].current?.querySelector('input')?.focus({ preventScroll: true });
      return;
    }
    setMissing(false);
    const optNum = (v) => (v === '' ? null : Number(v));
    const pet = {
      name, species, ...(species === 'other' ? { kind: form.kind.trim() } : {}), breed: form.breed.trim(), birth: form.birth || null, weight: optNum(form.weight), sex: form.sex, neut: form.neut,
      photos: photos.length ? photos : [SPECIES_PLACEHOLDER[species]], traits,
      healthTags, feedTags, feedTimes,
      health: form.health.trim(), care: form.care.trim(), vet: form.vet.trim(), vacc: form.vacc,
    };
    if (editing) {
      d.updatePet(editIndex, pet);
      d.toast(t('dash.toast.petSaved', { name }));
    } else {
      d.addPet(pet);
      d.toast(t('dash.toast.petAdded', { name }));
    }
    d.closeModal();
  }

  return (
    <Modal open={open} onClose={d.closeModal} labelledBy="petModalTitle" panelAs="form" panelProps={{ noValidate: true, onSubmit }}>
      <div className="dash-modal__head">
        <h2 id="petModalTitle">{t(editing ? 'dash.editPetTitle' : 'dash.addPetTitle')}</h2>
        <button type="button" className="icon-btn icon-btn--plain" data-close aria-label={t('dash.close')}><Icon name="x" /></button>
      </div>
      <div className="dash-modal__body">
        <div>
          <p className="dash-label"><span>{t('dash.photos')}</span> <small>(<span>{t('dash.photosHint')}</span>)</small></p>
          <label className={`dash-drop${over ? ' is-over' : ''}`} onDragEnter={dragOn} onDragOver={dragOn} onDragLeave={dragOff}
            onDrop={(e) => { dragOff(e); addPhotos(e.dataTransfer.files); }}>
            <span className="tile tile--accent"><Icon name="image-plus" size="lg" /></span>
            <b><span>{t('dash.drop')}</span> <span>{t('dash.browse')}</span></b>
            <small>{t('dash.dropHint')}</small>
            <input type="file" accept="image/*" multiple hidden onChange={(e) => { addPhotos(e.target.files); e.target.value = ''; }} />
          </label>
          <div className="dash-thumbs">
            {photos.map((src, i) => (
              <div key={i} className="dash-thumb"><img src={src} alt="" />
                <button type="button" aria-label={t('dash.remove')} onClick={() => setPhotos((p) => p.filter((_, k) => k !== i))}><Icon name="x" size="xs" /></button>
                {i === 0 && <span className="pill pill--accent">{t('dash.cover')}</span>}
              </div>
            ))}
          </div>
        </div>

        <div>
          <p className="dash-label">{t('dash.species')}</p>
          {/* rabbits & co. are "other animal" */}
          <ChipGroup value={species} onChange={pickSpecies}
            options={Object.keys(SPECIES).filter((v) => v !== 'rabbit').map((v) => ({ v, label: <>{SPECIES[v]} <span>{t('pet.' + v)}</span></> }))} />
          {/* "Other animal": which one — sitters and vets need to know */}
          {species === 'other' && (
            <div className="field" ref={refs.kind} style={{ marginTop: '.6rem' }}><Icon name="paw-print" /><div className="field__body"><label htmlFor="ptKind">{t('pet.kind')} *</label>
              <input id="ptKind" autoComplete="off" placeholder={t('pet.kindPh')} value={form.kind} onChange={set('kind')} /></div></div>
          )}
        </div>

        <div className="dash-grid-2">
          <div className="field" ref={nameField}><Icon name="paw-print" /><div className="field__body"><label htmlFor="ptName">{t('dash.petName')} *</label>
            <input id="ptName" placeholder={t('dash.petNamePh')} value={form.name} onChange={(e) => { set('name')(e); nameField.current.classList.remove('is-error'); }} /></div></div>
          <div className="field" ref={refs.breed}><Icon name="dna" /><div className="field__body"><label htmlFor="ptBreed">{t('dash.breed')} *</label>
            {/* typed by hand (no list to pick from) */}
            <input id="ptBreed" autoComplete="off" placeholder={t('dash.breedPh')} value={form.breed} onChange={set('breed')} /></div></div>
          <div>
            <div className="field" ref={refs.birth}><Icon name="cake" /><div className="field__body"><label htmlFor="ptBirth">{t('dash.birth')} *</label>
              <input id="ptBirth" type="date" max={ymd(new Date())} value={form.birth} onChange={set('birth')} /></div></div>
            {/* the age is counted from the birth date — nobody has to update it */}
            <p className="muted dash-birth-age">{form.birth && f.petAge({ birth: form.birth }) ? t('dash.ageNow', { age: f.petAge({ birth: form.birth }) }) : t('dash.birthHint')}</p>
          </div>
          <div className="field" ref={refs.weight}><Icon name="weight" /><div className="field__body"><label htmlFor="ptWeight">{t('dash.weightKg')} *</label><input id="ptWeight" type="number" min="0" step="0.1" placeholder="12" value={form.weight} onChange={set('weight')} /></div></div>
          <div className="field"><Icon name="users" /><div className="field__body"><label htmlFor="ptSex">{t('dash.sex')}</label>
            <select id="ptSex" value={form.sex} onChange={set('sex')}><option value="female">{t('dash.female')}</option><option value="male">{t('dash.male')}</option></select></div></div>
          <div className="field"><Icon name="scissors" /><div className="field__body"><label htmlFor="ptNeut">{t('dash.spayed')}</label>
            <select id="ptNeut" value={form.neut} onChange={set('neut')}><option value="yes">{t('dash.yes')}</option><option value="no">{t('dash.no')}</option></select></div></div>
        </div>

        <div ref={refs.health} className="pet-pick">
          <p className="dash-label"><Icon name="heart-pulse" size="xs" /> {t('dash.health')} *</p>
          <ChipGroup multi value={healthTags} onChange={pickHealth} options={HEALTH[species].map((v) => ({ v, label: t('dash.health.' + v) }))} />
          <div className="field field--top" style={{ marginTop: '.6rem' }}><Icon name="pill" /><div className="field__body">
            <label htmlFor="ptHealth">{t(healthTags.includes('meds') ? 'dash.health.detailsMeds' : 'dash.health.details')}</label>
            <textarea id="ptHealth" rows="2" placeholder={t('dash.healthPh')} value={form.health} onChange={set('health')} /></div></div>
        </div>

        <div ref={refs.feed} className="pet-pick">
          <p className="dash-label"><Icon name="utensils" size="xs" /> {t('dash.feeding')} *</p>
          <ChipGroup multi value={feedTags} onChange={(v) => { setFeedTags(v); refs.feed.current?.classList.remove('is-error'); setMissing(false); }} options={FEEDING[species].map((v) => ({ v, label: t('dash.feed.' + v) }))} />
          <div className="pet-pick__row">
            <span className="muted">{t('dash.feed.timesLabel')}</span>
            <ChipGroup value={feedTimes} onChange={setFeedTimes} options={FEED_TIMES.map((n) => ({ v: n, label: t('dash.feed.times', { n }) }))} />
          </div>
          <div className="field field--top" style={{ marginTop: '.6rem' }}><Icon name="notebook-pen" /><div className="field__body">
            <label htmlFor="ptCare">{t('dash.feed.details')}</label>
            <textarea id="ptCare" rows="2" placeholder={t('dash.carePh')} value={form.care} onChange={set('care')} /></div></div>
        </div>

        <div className="pet-pick">
          <p className="dash-label">{t('dash.temperament')} <small>({t('dash.optional')})</small></p>
          <ChipGroup multi value={traits} onChange={setTraits} options={TRAITS_OF[species].map((v) => ({ v, label: t('dash.trait.' + v) }))} />
        </div>
        <div className="dash-grid-2">
          <div className="field"><Icon name="stethoscope" /><div className="field__body"><label htmlFor="ptVet">{t('dash.vetClinic')}</label><input id="ptVet" placeholder={t('dash.vetPh')} value={form.vet} onChange={set('vet')} /></div></div>
          <div className="field"><Icon name="syringe" /><div className="field__body"><label htmlFor="ptVacc">{t('dash.lastVacc')}</label><input id="ptVacc" type="date" value={form.vacc} onChange={set('vacc')} /></div></div>
        </div>
      </div>
      <div className="dash-modal__foot">
        {missing && <span className="field-err pet-missing">{t('dash.pet.missing')}</span>}
        <button type="button" className="btn btn--line btn--sm" data-close>{t('dash.cancel')}</button>
        <button type="submit" className="btn btn--primary btn--sm"><Icon name="check" size="sm" /> <span>{t('dash.savePet')}</span></button>
      </div>
    </Modal>
  );
}
