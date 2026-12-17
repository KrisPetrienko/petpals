/* New request → "Dog trainer" / "Vet": no dates, times or budget. The owner writes in their own words what they need,
   chooses how far the request goes (km), and the specialists within that radius answer with an offer:
     training → published like other requests (only trainers within `reach` see it); a trainer answers with a plan
                (sessions), a price for the course and the first session; the owner accepts one offer (lib/market.js)
     vetVisit → an open vet case to every clinic within `reach` (lib/vet.js askNearby); clinics answer with estimates
                and times, the owner compares and books one (dashboard/vet/VetCases.jsx → Answers) */
import { requireReady } from '../../../components/ReadyGate.jsx';
import { useMemo, useState } from 'react';
import Icon from '../../../components/Icon.jsx';
import { placeFromProfile, requestPlace } from '../../../components/AddressPicker.jsx';
import { distKm, fuzzGeo, profileGeo } from '../../../lib/geo.js';
import { inDays, readImages } from '../../../lib/utils.js';
import { readUsers } from '../../../lib/users.js';
import { readAccount } from '../../../lib/account.js';
import { askNearby, clinicsNear, myClinic } from '../../../lib/vet.js';
import { petCard } from '../vet/VetModals.jsx';
import { clinicPhone } from '../vet/VetCases.jsx';
import { useDash, useFmt } from '../shared.jsx';

const REACH = { training: { def: 40, min: 5, max: 50 }, vetVisit: { def: 25, min: 5, max: 50 } };
const URG = ['today', 'days', 'none'];

/* trainers within km of the owner (by the address in their profile) */
function trainersNear(geo, km) {
  if (!geo) return [];
  return readUsers().filter((u) => u.role === 'trainer').map((u) => { const g = profileGeo(readAccount(u.id).profile || {}); return g ? distKm(g, geo) : null; })
    .filter((x) => x != null && x <= km);
}

export default function AskFields({ svc, pet }) {
  const d = useDash();
  const f = useFmt();
  const { t } = f;
  const vet = svc === 'vetVisit';
  const R = REACH[svc];
  const [text, setText] = useState('');
  const [photos, setPhotos] = useState([]);
  const [urgency, setUrgency] = useState('days');
  const [start, setStart] = useState(inDays(3));
  const [reach, setReach] = useState(R.def);
  const [err, setErr] = useState('');
  const geo = useMemo(() => profileGeo(d.profile), [d.profile]);
  const near = useMemo(() => (vet ? clinicsNear(geo, reach).length : trainersNear(geo, reach).length), [vet, geo, reach]);
  const clinic = vet ? myClinic(d.uid) : null;
  const hint = vet ? ['seen', 'since', 'eats', 'meds'] : ['wrong', 'goal', 'when', 'where'];

  function send() {
    if (!pet) { setErr(t('vet.o.noPets')); return; }
    if (text.trim().length < 5) { setErr(t('ask.err.text')); return; }
    if (!vet && !(start >= inDays(0))) { setErr(t('ask.err.start')); return; }
    setErr('');
    if (vet) {
      if (!requireReady()) return;
      const c = askNearby({ ownerId: d.uid, pet: petCard(pet), text, photos, urgency, geo: fuzzGeo(geo), reach });
      d.toast(t('ask.sent.vet', { n: near }));
      setText(''); setPhotos([]);
      d.openModal({ vetCase: c.id });
      return;
    }
    d.publishRequest({
      svc: 'training', pet: pet.name, from: start, to: start, time: '', where: 'home', ...requestPlace(placeFromProfile(d.profile)),
      notes: text.trim(), budget: null, budgetKind: 'price', reach,
    });
    d.toast(t('ask.sent.train', { n: near }));
    setText('');
  }

  return (
    <div className="ask">
      <div>
        <p className="dash-label">{t(vet ? 'ask.whatVet' : 'ask.whatTrain')} <small className="muted">· {t('ask.ownWords')}</small></p>
        <textarea className="vt-area" rows={5} value={text} onChange={(e) => { setText(e.target.value); setErr(''); }} placeholder={t(vet ? 'ask.phVet' : 'ask.phTrain')} />
        <div className="ask__tips">{hint.map((k) => <span key={k}>{t('ask.tip.' + k)}</span>)}</div>
      </div>

      {vet && (
        <div>
          <p className="dash-label">{t('vet.o.photos')}</p>
          <div className="vt-upl">
            {photos.map((p, i) => <span key={i}><img src={p} alt="" /><button type="button" aria-label={t('vet.e.remove')} onClick={() => setPhotos(photos.filter((_, k) => k !== i))}><Icon name="x" size="xs" /></button></span>)}
            {photos.length < 3 && <label className="vt-upl__add"><Icon name="camera" /><input type="file" accept="image/*" multiple hidden onChange={async (e) => { const u = await readImages(e.target.files, 3 - photos.length, 900); setPhotos((ps) => [...ps, ...u]); e.target.value = ''; }} /></label>}
          </div>
        </div>
      )}

      {vet ? (
        <div>
          <p className="dash-label">{t('vet.o.urgent')}</p>
          <div className="dash-chips">{URG.map((u) => <button key={u} type="button" className={`chip chip--sm${u === 'today' ? ' chip--hot' : ''}`} aria-pressed={urgency === u} onClick={() => setUrgency(u)}>{t('vet.urg.' + u)}</button>)}</div>
          {urgency === 'today' && clinic && (
            <p className="ask__emerg"><Icon name="siren" size="sm" /> <span>{t('ask.emerg')}</span> <a href={'tel:' + String(clinicPhone(clinic).phone || '').replace(/[^\d+]/g, '')}>{clinicPhone(clinic).phone}</a></p>
          )}
        </div>
      ) : (
        <div className="field" style={{ maxWidth: '20rem' }}><Icon name="calendar-days" /><div className="field__body"><label htmlFor="askStart">{t('ask.start')}</label>
          <input id="askStart" type="date" min={inDays(0)} value={start} onChange={(e) => setStart(e.target.value)} /></div></div>
      )}

      <div className="ask__reach">
        <div className="ask__reach-top">
          <p className="dash-label" style={{ margin: 0 }}>{t('ask.reach')}</p>
          <b>{t('vet.o.km', { km: reach })}</b>
        </div>
        <input type="range" min={R.min} max={R.max} step="5" value={reach} onChange={(e) => setReach(Number(e.target.value))} aria-label={t('ask.reach')} />
        <p className={`ask__near${near ? '' : ' is-none'}`}><Icon name="radar" size="xs" /> {geo ? t(vet ? 'ask.nearVet' : 'ask.nearTrain', { n: near }) : t('ask.noGeo')}</p>
      </div>

      {err && <p className="vt-err">{err}</p>}
      <div className="dash-req-form__foot">
        <p><Icon name="info" size="xs" /> <span>{t(vet ? 'ask.noteVet' : 'ask.noteTrain')}</span></p>
        <button type="button" className="btn btn--primary btn--lg" onClick={send}><span>{t(vet ? 'ask.sendVet' : 'ask.sendTrain')}</span> <Icon name="send" size="sm" /></button>
      </div>
    </div>
  );
}
