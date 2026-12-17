/* PetPals — one address picker for every form (owner / provider profiles, requests, direct job offers):
     street + number with suggestions while typing (lib/geo.js searchAddress: Photon, Nominatim as a fallback),
     staircase / flat kept apart (it is for the person at the door, not for the map), postcode,
     "My location" (the device's position + the nearest address), a small map with a pin in the middle:
     drag the map so the pin is on the entrance, and a line that says how exact the point is.
   The value is a plain object { addr, unit, zip, city, country, geo, precision }; onChange gets the changed keys.
   Typing in the street / postcode drops the point (geo null), so a stale point never stays with a new address;
   the form looks the typed text up when it is saved. */
import { useEffect, useId, useRef, useState } from 'react';
import { useI18n } from '../i18n/I18nProvider.jsx';
import { formPlace, isExact, myPosition, reverseAddress, searchAddress } from '../lib/geo.js';
import { parsePlace } from '../lib/places.js';
import Icon from './Icon.jsx';
import '../styles/address.css';

const P_ICON = { house: 'badge-check', pin: 'badge-check', gps: 'badge-check', street: 'alert-triangle', area: 'alert-triangle', none: 'map-pin', check: 'map-pin' };

export default function AddressPicker({
  value, onChange, id = 'adr', near, country, streetLabel = 'adr.street',
  showUnit = true, showZip = true, privacy = null, errors = {}, fieldRef, inputRef, fixCity, locate: canLocate = true,
}) {
  const { t } = useI18n();
  const v = value || {};
  const [q, setQ] = useState(null); // what was typed last, for the suggestions (null = nothing to look up)
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(0);
  const [locating, setLocating] = useState(false);
  const [locErr, setLocErr] = useState(false);
  const listId = useId();
  const listRef = useRef(null);
  const text = v.addr ?? '';
  // the town chosen above helps the search, unless a town is typed after a comma
  const { list, state, reset } = useSuggest(q, { near: v.geo || near, country: v.country || country, city: v.city });
  useEffect(() => setActive(0), [list]);

  const pick = (p) => {
    const city = fixCity ? fixCity(p.city) : p.city;
    onChange({ addr: p.addr, zip: p.zip || v.zip || '', ...(city ? { city } : {}), ...(p.country ? { country: p.country } : {}), geo: p.geo, precision: p.precision });
    setQ(null); setOpen(false); reset();
  };

  const onKey = (e) => {
    if (!open || !list.length) return;
    if (e.key === 'ArrowDown') { e.preventDefault(); setActive((a) => Math.min(list.length - 1, a + 1)); }
    else if (e.key === 'ArrowUp') { e.preventDefault(); setActive((a) => Math.max(0, a - 1)); }
    else if (e.key === 'Enter') { e.preventDefault(); pick(list[active]); }
    else if (e.key === 'Escape') setOpen(false);
  };
  const onBlur = () => setTimeout(() => setOpen(false), 150);

  const locate = () => {
    setLocating(true); setLocErr(false);
    myPosition()
      .then(async (geo) => {
        const p = await reverseAddress(geo).catch(() => null);
        const city = p && (fixCity ? fixCity(p.city) : p.city);
        // the point is where the device is; the text is the nearest address to it
        onChange({ ...(p ? { addr: p.addr, zip: p.zip || '', ...(city ? { city } : {}), ...(p.country ? { country: p.country } : {}) } : {}), geo, precision: 'gps' });
      })
      .catch(() => setLocErr(true))
      .finally(() => setLocating(false));
  };

  const status = !v.geo ? 'none' : v.precision || 'check';
  const exact = isExact(v.precision);

  return (
    <div className="adr">
      <div className={`adr__row${showUnit ? ' adr__row--unit' : ''}${showZip ? ' adr__row--zip' : ''}`}>
        <div className="city-pick adr__street">
          <div className={`field${errors.addr ? ' is-error' : ''}`} ref={(el) => fieldRef?.('addr', el)}><Icon name="map-pin" /><div className="field__body">
            <label htmlFor={id + '-addr'}>{t(streetLabel)}</label>
            <input id={id + '-addr'} ref={inputRef} type="text" role="combobox" autoComplete="off" placeholder={t('adr.streetPh')}
              aria-expanded={open && (list.length > 0 || !!state)} aria-controls={listId} aria-autocomplete="list" aria-invalid={errors.addr || undefined}
              aria-activedescendant={open && list[active] ? `${listId}-${active}` : undefined}
              value={text} onFocus={() => setOpen(true)} onBlur={onBlur} onKeyDown={onKey}
              onChange={(e) => { setQ(e.target.value); setOpen(true); onChange({ addr: e.target.value, geo: null, precision: null }); }} />
          </div>{state === 'loading' && <span className="city-pick__spin" aria-hidden="true" />}</div>
          {open && (list.length > 0 || state === 'none' || state === 'offline') && (
            <ul className="card card--line city-pick__list adr__list" id={listId} role="listbox" ref={listRef}>
              {list.map((p, i) => (
                <li key={`${p.addr}|${p.zip}|${p.city}`} id={`${listId}-${i}`} role="option" aria-selected={i === active}
                  onMouseDown={(e) => { e.preventDefault(); pick(p); }} onMouseEnter={() => setActive(i)}>
                  <Icon name={p.precision === 'house' ? 'home' : 'map-pin'} size="xs" />
                  <span><b>{p.addr}</b>{p.sub && <small>{p.sub}</small>}</span>
                </li>
              ))}
              {state === 'none' && <li className="city-pick__none" aria-disabled="true">{t('adr.none')}</li>}
              {state === 'offline' && <li className="city-pick__none" aria-disabled="true">{t('adr.offline')}</li>}
            </ul>
          )}
        </div>
        {showUnit && (
          <div className="field" ref={(el) => fieldRef?.('unit', el)}><div className="field__body">
            <label htmlFor={id + '-unit'}>{t('adr.unit')}</label>
            <input id={id + '-unit'} type="text" placeholder={t('adr.unitPh')} autoComplete="address-line2" value={v.unit || ''} onChange={(e) => onChange({ unit: e.target.value })} />
          </div></div>
        )}
        {showZip && (
          <div className={`field${errors.zip ? ' is-error' : ''}`} ref={(el) => fieldRef?.('zip', el)}><div className="field__body">
            <label htmlFor={id + '-zip'}>{t('dash.zip')}</label>
            <input id={id + '-zip'} type="text" inputMode="numeric" autoComplete="postal-code" value={v.zip || ''} aria-invalid={errors.zip || undefined}
              onChange={(e) => onChange({ zip: e.target.value })} />
          </div></div>
        )}
      </div>

      <div className="adr__bar">
        <p className={`adr__status adr__status--${exact ? 'ok' : v.geo ? 'warn' : 'none'}`} role="status">
          <Icon name={P_ICON[status] || 'map-pin'} size="xs" /> <span>{t('adr.p.' + status)}</span>
        </p>
        {canLocate && (
          <button type="button" className="btn btn--soft btn--xs adr__locate" onClick={locate} disabled={locating}>
            <Icon name={locating ? 'loader-2' : 'locate-fixed'} size="xs" className={locating ? 'adr__spin' : ''} /> <span>{t(locating ? 'adr.locating' : 'adr.locate')}</span>
          </button>
        )}
      </div>
      {locErr && <p className="field-err">{t('adr.locateErr')}</p>}

      {v.geo && <PinMap geo={v.geo} onMove={(geo) => onChange({ geo, precision: 'pin' })} />}
      {privacy && <p className="adr__priv"><Icon name={privacy === 'biz' || privacy === 'clinic' ? 'store' : 'lock'} size="xs" /> <span>{t(privacy === 'biz' ? 'adr.privBiz' : privacy === 'clinic' ? 'adr.privClinic' : privacy === 'pro' ? 'adr.privPro' : 'adr.privOwner')}</span></p>}
    </div>
  );
}

/* ---------- The map: OpenStreetMap tiles, the pin stays in the middle, the map moves under it ---------- */
const TILE = 256;
const project = (g, z) => {
  const n = TILE * 2 ** z, s = Math.sin((g.lat * Math.PI) / 180);
  return { x: ((g.lng + 180) / 360) * n, y: (0.5 - Math.log((1 + s) / (1 - s)) / (4 * Math.PI)) * n };
};
const unproject = (p, z) => {
  const n = TILE * 2 ** z;
  return { lat: (Math.atan(Math.sinh(Math.PI * (1 - (2 * p.y) / n))) * 180) / Math.PI, lng: (p.x / n) * 360 - 180 };
};

export function PinMap({ geo, onMove, height = 190 }) {
  const { t } = useI18n();
  const box = useRef(null);
  const [w, setW] = useState(320);
  const [z, setZ] = useState(17);
  const [drag, setDragState] = useState(null); // { x0, y0, dx, dy } while dragging
  const dragRef = useRef(null); // the same, for pointer events that come faster than renders
  const setDrag = (x) => { dragRef.current = x; setDragState(x); };
  useEffect(() => {
    const el = box.current;
    if (!el) return undefined;
    const ro = new ResizeObserver(([e]) => setW(Math.round(e.contentRect.width) || 320));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const c0 = project(geo, z);
  const cx = c0.x - (drag?.dx || 0), cy = c0.y - (drag?.dy || 0);
  const left = cx - w / 2, top = cy - height / 2;
  const max = 2 ** z;
  const tiles = [];
  for (let ty = Math.floor(top / TILE); ty <= Math.floor((top + height) / TILE); ty++) {
    if (ty < 0 || ty >= max) continue;
    for (let tx = Math.floor(left / TILE); tx <= Math.floor((left + w) / TILE); tx++) {
      const wx = ((tx % max) + max) % max;
      tiles.push(<img key={`${tx}/${ty}`} alt="" draggable="false" src={`https://tile.openstreetmap.org/${z}/${wx}/${ty}.png`}
        style={{ left: tx * TILE - left, top: ty * TILE - top }} />);
    }
  }

  const move = (dx, dy) => onMove({ ...unproject({ x: c0.x - dx, y: c0.y - dy }, z) });
  const down = (e) => {
    if (e.button !== 0 || e.target.closest('button, a')) return;
    try { e.currentTarget.setPointerCapture(e.pointerId); } catch (_) { /* no capture: the drag still works inside the map */ }
    setDrag({ x0: e.clientX, y0: e.clientY, dx: 0, dy: 0 });
  };
  const moveP = (e) => { const d = dragRef.current; if (d) setDrag({ ...d, dx: e.clientX - d.x0, dy: e.clientY - d.y0 }); };
  const up = (e) => {
    const d = dragRef.current;
    if (!d) return;
    const dx = e.clientX - d.x0, dy = e.clientY - d.y0;
    if (Math.abs(dx) + Math.abs(dy) > 3) move(dx, dy);
    setDrag(null);
  };
  const onKey = (e) => {
    const k = { ArrowLeft: [24, 0], ArrowRight: [-24, 0], ArrowUp: [0, 24], ArrowDown: [0, -24] }[e.key];
    if (k) { e.preventDefault(); move(k[0], k[1]); }
    if (e.key === '+' || e.key === '=') setZ((x) => Math.min(19, x + 1));
    if (e.key === '-') setZ((x) => Math.max(12, x - 1));
  };

  return (
    <div className="adr-map">
      <div className={`adr-map__view${drag ? ' is-drag' : ''}`} ref={box} style={{ height }} tabIndex={0} role="application" aria-label={t('adr.drag')}
        onPointerDown={down} onPointerMove={moveP} onPointerUp={up} onPointerCancel={() => setDrag(null)} onKeyDown={onKey}
        onDoubleClick={() => setZ((x) => Math.min(19, x + 1))}>
        <div className="adr-map__tiles">{tiles}</div>
        <span className="adr-map__pin" aria-hidden="true"><Icon name="map-pin" /></span>
        <div className="adr-map__zoom">
          <button type="button" aria-label={t('adr.zoomIn')} onPointerDown={(e) => e.stopPropagation()} onClick={() => setZ((x) => Math.min(19, x + 1))}><Icon name="plus" size="xs" /></button>
          <button type="button" aria-label={t('adr.zoomOut')} onPointerDown={(e) => e.stopPropagation()} onClick={() => setZ((x) => Math.max(12, x - 1))}><Icon name="minus" size="xs" /></button>
        </div>
        <a className="adr-map__credit" href="https://www.openstreetmap.org/copyright" target="_blank" rel="noreferrer" onPointerDown={(e) => e.stopPropagation()}>© OpenStreetMap</a>
      </div>
      <p className="adr-map__hint"><Icon name="navigation" size="xs" /> {t('adr.drag')}</p>
    </div>
  );
}

/** The picker's value from a saved profile (the owner's home is where a new request starts) */
export function placeFromProfile(p = {}) {
  const x = formPlace({ ...p, ...parsePlace(p) });
  return { addr: x.addr || '', unit: x.unit || '', zip: x.zip || '', city: x.city || '', country: x.country || '', geo: x.geo, precision: x.precision };
}
/** A request's address fields from the picker: one line for people, the point for the map, the flat apart
    (only the provider who got the job sees the line and the flat; the job board shows the point rounded) */
export const requestPlace = (v) => ({
  addr: [v.addr, [v.zip, v.city].filter(Boolean).join(' ')].map((s) => String(s || '').trim()).filter(Boolean).join(', '),
  unit: String(v.unit || '').trim(), geo: v.geo ? { lat: v.geo.lat, lng: v.geo.lng } : null, precision: v.geo ? v.precision || null : null,
  place: { addr: String(v.addr || '').trim(), zip: v.zip || '', city: v.city || '', country: v.country || '' },
});

/** Suggestions for what is typed: after a short pause, the last request wins. q null / < 3 letters = nothing.
    → { list, state: '' | 'loading' | 'none' | 'offline', reset } */
export function useSuggest(q, { near, country, city } = {}) {
  const [list, setList] = useState([]);
  const [state, setState] = useState('');
  useEffect(() => {
    if (q == null || q.trim().length < 3) { setList([]); setState(''); return undefined; }
    const ctl = new AbortController();
    setState('loading');
    const timer = setTimeout(() => {
      searchAddress(q, { near, country, city, signal: ctl.signal })
        .then((r) => { setList(r); setState(r.length ? '' : 'none'); })
        .catch(() => { if (!ctl.signal.aborted) { setList([]); setState('offline'); } });
    }, 400);
    return () => { clearTimeout(timer); ctl.abort(); };
  }, [q]); // eslint-disable-line react-hooks/exhaustive-deps
  return { list, state, reset: () => { setList([]); setState(''); } };
}

/** A dropdown of suggestions under any input (the home page "where" field): the parent field gets .adr-anchor */
export function SuggestList({ q, open, near, country, onPick }) {
  const { t } = useI18n();
  const { list, state } = useSuggest(open ? q : null, { near, country });
  if (!open || (!list.length && state !== 'none' && state !== 'offline')) return null;
  return (
    <ul className="card card--line city-pick__list adr__list" role="listbox">
      {list.map((p) => (
        <li key={`${p.addr}|${p.zip}|${p.city}`} role="option" aria-selected="false" onMouseDown={(e) => { e.preventDefault(); onPick(p); }}>
          <Icon name={p.precision === 'house' ? 'home' : 'map-pin'} size="xs" />
          <span><b>{p.addr}</b>{p.sub && <small>{p.sub}</small>}</span>
        </li>
      ))}
      {state === 'none' && <li className="city-pick__none" aria-disabled="true">{t('adr.none')}</li>}
      {state === 'offline' && <li className="city-pick__none" aria-disabled="true">{t('adr.offline')}</li>}
    </ul>
  );
}
