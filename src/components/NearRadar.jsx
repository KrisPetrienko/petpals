/* "Top rated near you" radar: you in the centre, providers around you in their real direction and distance.
   Rings at round distances, each with how many people are in that belt. The first PHOTOS providers (in the list's
   current sort order) are photos — nudged along their ring so they never cover each other, "you" or a ring label;
   everyone else is a small dot (green = free today). Works the same with 4 or 400 people:
   - the radar zooms itself to where the people are (lib/radar.js → autoZoom): a crowd close by → smaller rings;
   - people beyond the edge stay on the rim in their direction, the rim says how many are further away;
   - "+" / "−" zoom by hand, "Whole radius" goes back to the search radius.
   Hover links the radar and the list both ways (hl / onHover); a click opens the profile like the list does. */
import { useEffect, useMemo, useRef, useState } from 'react';
import { useI18n } from '../i18n/I18nProvider.jsx';
import { money, num } from '../lib/utils.js';
import { autoZoom, beltCounts, radiusOf, zoomSteps } from '../lib/radar.js';
import Icon from './Icon.jsx';

const PHOTOS = 10;
const PHOTO_MAX_R = 46; // % — a photo on the rim still fits inside the radar

/**
 * people: providers with dist (km) and x / y (0–100 map position around the search point at 50 / 50, see Home.jsx)
 * km: the search radius; mapR: the x / y scale of those positions; hl / onHover: the highlighted provider id;
 * onOpen(p): open a profile; isFree(p): free today; priceOf(p) → { amount, kind }
 */
export default function NearRadar({ people, km, mapR, hl, onHover, onOpen, isFree, priceOf }) {
  const { t, locale } = useI18n();
  const stageRef = useRef(null);
  const [size, setSize] = useState(400);
  useEffect(() => {
    const el = stageRef.current;
    if (!el || !('ResizeObserver' in window)) return undefined;
    const ro = new ResizeObserver(([e]) => setSize(e.contentRect.width || 400));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  /* Zoom: automatic until the visitor presses + / − (then theirs, until the search changes) */
  const steps = useMemo(() => zoomSteps(km), [km]);
  const dists = useMemo(() => people.map((p) => p.dist), [people]);
  const auto = useMemo(() => autoZoom(dists, km, PHOTOS), [dists, km]);
  const [manual, setManual] = useState(null);
  useEffect(() => { setManual(null); }, [people, km]); // new search → back to the automatic zoom
  const zi = Math.min(manual ?? auto, steps.length - 1);
  const rings = steps[zi];
  const edge = rings[2]; // the outer ring = the radar's edge
  const full = zi === steps.length - 1;
  const { counts, beyond } = beltCounts(dists, rings);

  const rOf = (d) => radiusOf(d, edge);
  const angleOf = (p) => Math.atan2((p.y - 50) / mapR.y, (p.x - 50) / mapR.x);

  const { photos, dots } = useMemo(() => {
    const gap = (4.5 * 16 / size) * 100; // one photo + its price tag, in % of the stage
    const placed = [{ x: 50, y: 50 }, ...rings.map((r) => ({ x: 50, y: 50 - rOf(r) }))]; // "you" and the ring labels
    if (beyond) placed.push({ x: 50, y: 100 - 1.5 }); // the "further away" label at the bottom of the rim
    const out = people.slice(0, PHOTOS).map((p) => {
      let r = Math.min(rOf(p.dist), PHOTO_MAX_R), x = 50, y = 50;
      const a0 = angleOf(p);
      for (let tries = 0; tries <= 160; tries++) {
        // try the true direction, then 14° steps either side; a full turn and still crowded → a little further out
        const a = a0 + ((tries % 2 ? 1 : -1) * Math.ceil(tries / 2) * 14 * Math.PI) / 180;
        x = 50 + r * Math.cos(a); y = 50 + r * Math.sin(a);
        if (placed.every((q) => Math.hypot(q.x - x, q.y - y) > gap)) break;
        if (tries && tries % 26 === 0) r = Math.min(r + 5, PHOTO_MAX_R);
      }
      placed.push({ x, y });
      return { p, x, y };
    });
    const rest = people.slice(PHOTOS).map((p) => {
      const r = rOf(p.dist), a = angleOf(p);
      return { p, x: 50 + r * Math.cos(a), y: 50 + r * Math.sin(a), out: p.dist > edge };
    });
    return { photos: out, dots: rest };
  }, [people, edge, size, beyond]); // eslint-disable-line react-hooks/exhaustive-deps

  const fmtKm = (v) => new Intl.NumberFormat(locale, { maximumFractionDigits: 2 }).format(v); // 0,25 · 0,5 · 1 · 25
  const tip = (p) => `${p.name} · ${t('prole.' + p.role)} · ${t('unit.km', { km: num(locale, p.dist) })} · ${t('price.' + priceOf(p).kind, { p: money(locale, priceOf(p).amount) })}`;

  return (
    <div className="radar">
      <div className="radar__stage" ref={stageRef}>
        <div className="radar__sweep" aria-hidden="true" />
        <div className="radar__pulse" aria-hidden="true" /><div className="radar__pulse radar__pulse--b" aria-hidden="true" />
        {rings.map((r, i) => (
          <div key={r} className="radar__ring" style={{ width: rOf(r) * 2 + '%', height: rOf(r) * 2 + '%' }}>
            <span>{t('radar.ring', { km: fmtKm(r), n: num(locale, counts[i]) })}</span>
          </div>
        ))}
        {beyond > 0 && <span className="radar__beyond">{t('radar.beyond', { n: num(locale, beyond) })}</span>}
        {/* everyone beyond the photos: a dot each (the list has them all for keyboard and screen readers) */}
        {dots.map(({ p, x, y, out }) => (
          <span key={p.id} className={`radar__pt${isFree(p) ? ' is-free' : ''}${out ? ' is-out' : ''}${hl === p.id ? ' is-hot' : ''}`} style={{ left: x + '%', top: y + '%' }}
            data-tip={tip(p)} aria-hidden="true" onMouseEnter={() => onHover(p.id)} onMouseLeave={() => onHover(null)} onClick={() => onOpen(p)} />
        ))}
        {photos.map(({ p, x, y }, i) => (
          <button key={p.id} type="button" className={`radar__dot${isFree(p) ? ' is-free' : ''}${hl === p.id ? ' is-hot' : ''}`}
            style={{ left: x + '%', top: y + '%', animationDelay: i * 60 + 'ms' }} aria-label={t('prof.open', { name: p.name })}
            onMouseEnter={() => onHover(p.id)} onMouseLeave={() => onHover(null)} onFocus={() => onHover(p.id)} onBlur={() => onHover(null)} onClick={() => onOpen(p)}>
            <img src={p.photo} alt="" loading="lazy" width="46" height="46" />
            <span className="radar__price">{money(locale, priceOf(p).amount)}</span>
            <span className="radar__tip" aria-hidden="true">{tip(p)}</span>
          </button>
        ))}
        <span className="radar__me">{t('radar.you')}</span>
      </div>
      {steps.length > 1 && (
        <div className="radar__zoom">
          <button type="button" onClick={() => setManual(Math.max(0, zi - 1))} disabled={zi === 0} aria-label={t('map.zoomIn')} title={t('map.zoomIn')}><Icon name="plus" size="sm" /></button>
          <button type="button" onClick={() => setManual(Math.min(steps.length - 1, zi + 1))} disabled={full} aria-label={t('map.zoomOut')} title={t('map.zoomOut')}><Icon name="minus" size="sm" /></button>
        </div>
      )}
      {!full && (
        <button type="button" className="radar__fit" onClick={() => setManual(steps.length - 1)}>
          <Icon name="locate-fixed" size="xs" />{t('radar.fit', { km: fmtKm(steps[steps.length - 1][2]) })}
        </button>
      )}
      <div className="radar__legend">
        <span><i className="is-free" />{t('radar.free')}</span><span><i />{t('radar.later')}</span><span><i className="is-me" />{t('map.you')}</span>
      </div>
    </div>
  );
}
