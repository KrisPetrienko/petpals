/* Leave a review for a completed booking: overall stars (with hover preview), detail ratings, tags, text. */
import { useEffect, useRef, useState } from 'react';
import Icon from '../../../components/Icon.jsx';
import Modal from '../../../components/Modal.jsx';
import { ASPECTS, REVIEW_TAGS } from '../data.js';
import { ChipGroup, proKey, sitterOf, useDash, useFmt } from '../shared.jsx';

function StarButtons({ value, onPick, onHover, size }) {
  const { t } = useFmt();
  return [1, 2, 3, 4, 5].map((i) => (
    <button key={i} type="button" role="radio" aria-checked={i === value} aria-label={t('dash.rev.stars', { n: i })}
      className={i <= value ? 'is-on' : ''} onClick={() => onPick(i)} onMouseEnter={onHover ? () => onHover(i) : undefined}>
      <Icon name="star" size={size} />
    </button>
  ));
}

export default function ReviewModal({ id }) {
  const f = useFmt();
  const d = useDash();
  const { t } = f;
  const [rating, setRating] = useState(0);
  const [hover, setHover] = useState(0);
  const [aspects, setAspects] = useState({});
  const [touched, setTouched] = useState({});
  const [tags, setTags] = useState([]);
  const [text, setText] = useState('');
  const [recommend, setRecommend] = useState(true);
  const last = useRef(null);
  const live = id != null ? d.requests.find((r) => r.id === id) : null;
  if (live) last.current = live;
  const r = last.current;

  useEffect(() => {
    if (id == null) return;
    setRating(0); setHover(0); setAspects({}); setTouched({}); setTags([]); setText(''); setRecommend(true);
  }, [id]);

  function pickOverall(v) {
    setRating(v);
    // pre-fill detail ratings the user hasn't touched yet
    setAspects((a) => Object.fromEntries(ASPECTS.map((k) => [k, touched[k] ? a[k] : v])));
  }

  function onSubmit(e) {
    e.preventDefault();
    if (!live || !rating) return;
    d.saveReview(live.id, {
      rating,
      aspects: Object.fromEntries(ASPECTS.map((a) => [a, aspects[a] || rating])),
      tags, text: text.trim(), recommend,
    });
    d.closeModal();
    d.toast(t('dash.toast.reviewed', { name: sitterOf(live)?.name }));
  }

  const shown = hover || rating;
  const s = r && sitterOf(r);

  return (
    <Modal open={id != null} onClose={d.closeModal} labelledBy="reviewTitle" panelAs="form" panelClass="dash-modal__panel--sm" panelProps={{ noValidate: true, onSubmit }}>
      <div className="dash-modal__head">
        <h2 id="reviewTitle">{t('dash.rev.title')}</h2>
        <button type="button" className="icon-btn icon-btn--plain" data-close aria-label={t('dash.close')}><Icon name="x" /></button>
      </div>
      <div className="dash-modal__body">
        {r && s && (
          <div className="dash-summary">
            <img src={s.img} alt="" style={{ borderRadius: '50%' }} />
            <div><b>{s.name}</b><small>{f.svcName(r.svc)} · {r.pet} · {f.dateRange(r.from, r.to)}</small></div>
          </div>
        )}

        <div className="dash-rate">
          <p className="dash-label" style={{ textAlign: 'center' }}>{t('dash.rev.how')}</p>
          <div className="dash-stars dash-stars--lg" role="radiogroup" aria-label={t('dash.rev.how')} onMouseLeave={() => setHover(0)}>
            <StarButtons value={shown} onPick={pickOverall} onHover={setHover} />
          </div>
          <p className={`dash-rate__label${shown ? '' : ' is-hint'}`}>{shown ? t('dash.rev.l' + shown) : t('dash.rev.pick')}</p>
        </div>

        <div>
          <p className="dash-label">{t('dash.rev.aspects')}</p>
          <div className="dash-aspects">
            {ASPECTS.map((a) => (
              <div key={a}>
                <span>{t('dash.rev.a.' + a)}</span>
                <span className="dash-stars" role="radiogroup" aria-label={t('dash.rev.a.' + a)}>
                  <StarButtons value={aspects[a] || 0} onPick={(v) => { setAspects((x) => ({ ...x, [a]: v })); setTouched((x) => ({ ...x, [a]: true })); }} />
                </span>
              </div>
            ))}
          </div>
        </div>

        <div>
          <p className="dash-label">{t('dash.rev.tags')}</p>
          <ChipGroup multi value={tags} onChange={setTags} options={REVIEW_TAGS.map((v) => ({ v, label: t('dash.rev.t.' + v) }))} />
        </div>

        <div className="field field--top"><Icon name="pen-line" /><div className="field__body"><label htmlFor="reviewText">{t('dash.rev.text')}</label>
          <textarea id="reviewText" rows="4" placeholder={t('dash.rev.textPh')} value={text} onChange={(e) => setText(e.target.value)} /></div></div>
        <label className="dash-check" style={{ margin: 0 }}><input type="checkbox" checked={recommend} onChange={(e) => setRecommend(e.target.checked)} /> <span>{t(proKey('dash.rev.recommend', r))}</span></label>
        <p className="dash-secure" style={{ justifyContent: 'flex-start' }}><Icon name="globe" size="xs" /> <span>{t(proKey('dash.rev.public', r))}</span></p>
      </div>
      <div className="dash-modal__foot">
        <button type="button" className="btn btn--line btn--sm" data-close>{t('dash.cancel')}</button>
        <button type="submit" className="btn btn--primary btn--sm" disabled={!rating}><Icon name="send" size="sm" /> <span>{t('dash.rev.submit')}</span></button>
      </div>
    </Modal>
  );
}
