/* Daily care checklist the owner writes for a boarding / sitting request: items with an optional time,
   quick-add suggestions, a starter list per species. The sitter ticks items off every day (see lib/market.js). */
import { useEffect, useRef, useState } from 'react';
import Icon from '../../components/Icon.jsx';
import { checkId } from '../../lib/market.js';
import { CHECKLIST_SVCS } from './data.js';
import { useFmt } from './shared.jsx';

export { CHECKLIST_SVCS };

/* Quick-add suggestions [key, time] */
const SUGGEST = [['feedAm', '08:00'], ['feedPm', '19:00'], ['walkAm', '08:30'], ['walkPm', '21:00'], ['water', ''], ['litter', ''], ['meds', '09:00'], ['play', ''], ['photo', '18:00']];
const STARTER = { dog: ['feedAm', 'walkAm', 'feedPm', 'walkPm'], cat: ['feedAm', 'feedPm', 'litter', 'water'] };

/** Starter checklist for a species (texts in the current language, then they are the owner's own text) */
export function starterChecklist(species, t) {
  const keys = STARTER[species] || ['feedAm', 'water'];
  return keys.map((k) => ({ id: checkId(), text: t('dash.cl.s.' + k), time: SUGGEST.find(([x]) => x === k)[1] }));
}

/* An item is for every day (no day) or for one date of the stay (day: 'YYYY-MM-DD', e.g. a bath before going home) */
export const itemsOn = (items, iso) => (items || []).filter((it) => !it.day || it.day === iso);
/** The stay's dates from..to (at most 60) */
export function stayDays(from, to) {
  const out = [];
  if (!from) return out;
  for (let x = new Date(from + 'T00:00'); out.length < 60; x.setDate(x.getDate() + 1)) {
    const iso = `${x.getFullYear()}-${String(x.getMonth() + 1).padStart(2, '0')}-${String(x.getDate()).padStart(2, '0')}`;
    if (iso > (to || from)) break;
    out.push(iso);
  }
  return out;
}

/* "Every day" or one day of the stay: a pill that opens a small card — a wide "every day" row and the stay's days as tiles
   (weekday, the date, "day N"); closes on a pick, a click outside or Esc */
function DayPick({ days, value, onPick }) {
  const { t, locale, shortDate } = useFmt();
  const [open, setOpen] = useState(false);
  const box = useRef(null);
  useEffect(() => {
    if (!open) return undefined;
    const out = (e) => { if (!box.current?.contains(e.target)) setOpen(false); };
    const esc = (e) => { if (e.key === 'Escape') { e.stopPropagation(); setOpen(false); } };
    document.addEventListener('pointerdown', out);
    document.addEventListener('keydown', esc, true);
    return () => { document.removeEventListener('pointerdown', out); document.removeEventListener('keydown', esc, true); };
  }, [open]);
  const wd = new Intl.DateTimeFormat(locale, { weekday: 'short' });
  const mon = new Intl.DateTimeFormat(locale, { month: 'short' });
  const at = (iso) => new Date(iso + 'T12:00');
  const pick = (d) => { onPick(d); setOpen(false); };
  const n = value ? days.indexOf(value) + 1 : 0;
  return (
    <span className={`cl-daypick${open ? ' is-open' : ''}`} ref={box}>
      <button type="button" className={`cl-pill${value ? ' is-once' : ''}`} aria-haspopup="true" aria-expanded={open} aria-label={t('dash.cl.when')} onClick={() => setOpen((x) => !x)}>
        <Icon name={value ? 'calendar-check' : 'repeat'} size="xs" />
        <span>{value ? t('dash.cl.dayN', { n, date: shortDate(value) }) : t('dash.cl.daily')}</span>
        <Icon name="chevron-down" size="xs" className="cl-daypick__chev" />
      </button>
      {open && (
        <div className="cl-daypick__pop" role="dialog">
          <button type="button" className={`cl-daypick__all${!value ? ' is-on' : ''}`} onClick={() => pick(null)}>
            <span className="cl-daypick__ic"><Icon name="repeat" size="sm" /></span>
            <span><b>{t('dash.cl.daily')}</b><small>{t('dash.cl.dailySub', { n: days.length })}</small></span>
            {!value && <Icon name="check" size="sm" className="cl-daypick__ok" />}
          </button>
          <p className="cl-daypick__lbl">{t('dash.cl.oneDay')}</p>
          <div className="cl-daypick__grid">
            {days.map((iso, k) => (
              <button key={iso} type="button" className={`cl-daypick__day${iso === value ? ' is-on' : ''}${k === 0 ? ' is-first' : ''}${k === days.length - 1 ? ' is-last' : ''}`} onClick={() => pick(iso)}>
                <small>{wd.format(at(iso))}</small>
                <b>{at(iso).getDate()}</b>
                <small>{mon.format(at(iso)).replace('.', '')}</small>
                <em>{k === 0 ? t('dash.cl.arrive') : k === days.length - 1 ? t('dash.cl.leave') : t('dash.cl.dayShort', { n: k + 1 })}</em>
              </button>
            ))}
          </div>
        </div>
      )}
    </span>
  );
}

/* what a task is about (any language): a coloured icon for it */
const KINDS = [
  ['feed', /корм|ед[аы]|еду|завтрак|ужин|feed|food|meal|ruok|syö|mat\b|mata|utfodr/i],
  ['walk', /гул|прогул|walk|lenk|ulko|promen|rasta/i],
  ['meds', /лекар|таблет|капл|укол|med|pill|lääk|tablet/i],
  ['water', /вод|пить|water|vesi|vett|vatten/i],
  ['litter', /лот|туалет|litter|hiek|kattlåd|sand/i],
  ['play', /игр|поигр|play|leik|lek/i],
  ['photo', /фото|снимок|photo|kuva|bild|foto/i],
  ['groom', /расчес|причес|купа|мыть|brush|bath|harj|pes|bad|borsta/i],
];
export const kindOf = (text) => (KINDS.find(([, re]) => re.test(String(text || ''))) || ['other'])[0];
export const KIND_ICON = { feed: 'utensils', walk: 'footprints', meds: 'pill', water: 'droplet', litter: 'sparkles', play: 'heart', photo: 'camera', groom: 'scissors', other: 'check' };
const SUGG_KIND = { feedAm: 'feed', feedPm: 'feed', walkAm: 'walk', walkPm: 'walk', water: 'water', litter: 'litter', meds: 'meds', play: 'play', photo: 'photo' };

/** Drop empty rows, trim texts, sort by time (items without a time go last) */
export const cleanChecklist = (items) => items
  .map((it) => ({ ...it, text: it.text.trim() }))
  .filter((it) => it.text)
  .sort((a, b) => (a.time || '99').localeCompare(b.time || '99'));

export default function ChecklistEditor({ items, onChange, idPrefix = 'cl', species, days = [] }) {
  const f = useFmt();
  const { t } = f;
  const multi = days.length > 1; // several days: each item for every day or for one of them
  const listRef = useRef(null);
  const focusNew = useRef(false);

  // focus the text of a row that was just added
  useEffect(() => {
    if (!focusNew.current) return;
    focusNew.current = false;
    listRef.current?.querySelector('li:last-child input[type="text"]')?.focus();
  }, [items.length]);

  const set = (id, patch) => onChange(items.map((it) => (it.id === id ? { ...it, ...patch } : it)));
  const add = (text = '', time = '') => { focusNew.current = !text; onChange([...items, { id: checkId(), text, time }]); };
  const used = new Set(items.map((it) => it.text.trim().toLowerCase()));
  // what fits the pet: no walks for cats and small pets, no litter box for dogs
  const fits = ([k]) => (species === 'dog' ? k !== 'litter' : species ? !k.startsWith('walk') : true);
  const suggestions = SUGGEST.filter(fits).filter(([k]) => !used.has(t('dash.cl.s.' + k).toLowerCase()));

  return (
    <div className="cl-edit">
      {multi && <p className="cl-edit__hint"><Icon name="calendar-days" size="xs" /> {t('dash.cl.daysHint', { n: days.length })}</p>}
      {items.length > 0 ? (
        <ul className="cl-edit__list cl-edit__list--v2" ref={listRef}>
          {items.map((it, i) => {
            const k = kindOf(it.text);
            return (
              <li key={it.id} className={`cl-card cl-k-${k}`}>
                <span className="cl-card__ic"><Icon name={KIND_ICON[k]} size="sm" /></span>
                <div className="cl-card__main">
                  <input type="text" className="cl-card__text" value={it.text} placeholder={t('dash.cl.ph')} maxLength={120}
                    aria-label={`${t('dash.cl.item')} ${i + 1}`} id={`${idPrefix}-${i}`}
                    onChange={(e) => set(it.id, { text: e.target.value })}
                    onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); add(); } }} />
                  <div className="cl-card__meta">
                    <label className={`cl-pill${it.time ? ' is-set' : ''}`}>
                      <Icon name="clock" size="xs" />
                      <input type="time" value={it.time} aria-label={`${t('dash.cl.time')} ${i + 1}`} onClick={(e) => { try { e.currentTarget.showPicker?.(); } catch (_) { /* older browsers: type it */ } }} onChange={(e) => set(it.id, { time: e.target.value })} />
                      {!it.time && <span>{t('dash.cl.anyTime')}</span>}
                    </label>
                    {multi && <DayPick days={days} value={days.includes(it.day) ? it.day : null} onPick={(day) => set(it.id, { day })} />}
                  </div>
                </div>
                <button type="button" className="icon-btn icon-btn--plain cl-edit__del" aria-label={t('dash.cl.remove')} title={t('dash.cl.remove')}
                  onClick={() => onChange(items.filter((x) => x.id !== it.id))}>
                  <Icon name="x" size="sm" />
                </button>
              </li>
            );
          })}
        </ul>
      ) : <p className="cl-edit__empty">{t('dash.cl.empty')}</p>}

      <button type="button" className="cl-add" onClick={() => add()}>
        <Icon name="plus" size="sm" /> <span>{t('dash.cl.add')}</span>
      </button>

      {suggestions.length > 0 && (
        <div className="cl-sugg">
          <p>{t('dash.cl.suggest')}</p>
          <div className="cl-sugg__grid">
            {suggestions.map(([k, time]) => (
              <button key={k} type="button" className={`cl-sugg__tile cl-k-${SUGG_KIND[k]}`} onClick={() => add(t('dash.cl.s.' + k), time)}>
                <span className="cl-card__ic"><Icon name={KIND_ICON[SUGG_KIND[k]]} size="xs" /></span>
                <span><b>{t('dash.cl.s.' + k)}</b>{time && <small>{time}</small>}</span>
                <Icon name="plus" size="xs" className="cl-sugg__plus" />
              </button>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

/** Read-only view of a checklist for one day: each item with ✓ and the time the sitter ticked it */
export function ChecklistDay({ cl, day }) {
  const { t } = useFmt();
  const marks = cl.done?.[day] || {};
  return (
    <ul className="cl-day">
      {itemsOn(cl.items, day).map((it) => (
        <li key={it.id} className={marks[it.id] ? 'is-done' : ''}>
          <span className="cl-day__box" aria-hidden="true">{marks[it.id] && <Icon name="check" size="xs" />}</span>
          <span className="cl-day__text">{it.time && <b>{it.time}</b>} {it.text}</span>
          <small>{marks[it.id] ? t('dash.cl.doneAt', { time: marks[it.id] }) : t('dash.cl.notDone')}</small>
        </li>
      ))}
    </ul>
  );
}
