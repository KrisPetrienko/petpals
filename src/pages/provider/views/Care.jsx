/* Pets staying with the provider. On top a board of 10 days (3 back, today, 6 ahead): one lane per guest, its stay as a bar —
   who is here when, who arrives / leaves today. Tap a guest → below: its arrival, the owner's checklist by day, notes,
   photo reports, check-out (GuestCard). */
import { useState } from 'react';
import { KIND_ICON, itemsOn, kindOf, stayDays } from '../../dashboard/ChecklistEditor.jsx';
import Icon from '../../../components/Icon.jsx';
import { readImages, toDate, ymd } from '../../../lib/utils.js';
import { useDash, useFmt } from '../../dashboard/shared.jsx';
import { EmptyState, SPECIES_EMOJI, daysBetween, ownerOf } from '../shared.jsx';

export default function Care() {
  const { t } = useFmt();
  const d = useDash();
  return (
    <section className="dash-view">
      <div className="dash-head">
        <div><h1 className="dash-h1">{t('pro.nav.care')}</h1><p className="dash-lead">{t('pro.care.lead')}</p></div>
        <span className="pill pill--amber"><Icon name="bed-double" size="xs" /> {t('pro.care.guests', { n: d.guests.length })}</span>
      </div>
      {d.guests.length ? <StayBoard /> : <EmptyState icon="bed-double" text={t('pro.care.empty')} />}
    </section>
  );
}

const SPAN = 10; // days on the board
const BACK = 3; // of them before today

/* where a stay stands today: arrive (dates have begun, not confirmed) · out (leaves today) · now · soon */
const stateOf = (g, today) => (g.inAt ? (g.to <= today ? 'out' : 'now') : g.from <= today ? 'arrive' : 'soon');
const ORDER = { arrive: 0, out: 1, now: 2, soon: 3 };

function StayBoard() {
  const f = useFmt();
  const d = useDash();
  const { t } = f;
  const today = ymd(new Date());
  const first = new Date(today + 'T12:00'); first.setDate(first.getDate() - BACK);
  const days = Array.from({ length: SPAN }, (_, i) => { const x = new Date(first); x.setDate(x.getDate() + i); return x; });
  const startIso = ymd(days[0]);
  const list = [...d.guests].sort((a, b) => (ORDER[stateOf(a, today)] - ORDER[stateOf(b, today)]) || (a.from < b.from ? -1 : 1));
  const [sel, setSel] = useState(null);
  const g = list.find((x) => x.id === sel) || list[0];
  const wd = new Intl.DateTimeFormat(f.locale, { weekday: 'short' });

  const label = (x, st) => {
    if (st === 'arrive') return [x.from < today ? 'alert-triangle' : 'door-open', t(x.from < today ? 'pro.stay.late' : 'pro.stay.g.arrive')];
    if (st === 'out') return ['log-out', t('pro.stay.outToday')];
    if (st === 'now') {
      const n = Math.max(1, daysBetween(x.from, x.to)) + 1;
      return ['moon', t('pro.care.day', { d: Math.min(n, daysBetween(x.from, today) + 1), n })];
    }
    return ['calendar-clock', `${f.shortDate(x.from)} → ${f.shortDate(x.to)}`];
  };

  return (
    <>
      <div className="card pro-board" role="grid">
        <div className="pro-board__row pro-board__head" role="row">
          <span />
          {days.map((x) => {
            const iso = ymd(x);
            return <span key={iso} className={`pro-board__d${iso === today ? ' is-today' : ''}`}>{iso === today ? t('ocal.today') : wd.format(x)}<b>{x.getDate()}</b></span>;
          })}
        </div>
        {list.map((x) => {
          const st = stateOf(x, today);
          // a stay runs from noon of the arrival day to noon of the departure day
          const l = Math.max(0, daysBetween(startIso, x.from) + 0.5);
          const r = Math.min(SPAN, daysBetween(startIso, x.to) + 0.5);
          const [ic, text] = label(x, st);
          return (
            <div key={x.id} role="row" className={`pro-board__row${x.id === g.id ? ' is-sel' : ''}`} onClick={() => setSel(x.id)}>
              <button type="button" className="pro-board__who" aria-pressed={x.id === g.id}>
                <img src={x.img} alt="" />
                <span><b>{x.pet}</b><small>{ownerOf(x.owner).name}</small></span>
              </button>
              <span className="pro-board__lane">
                <i className="pro-board__now" style={{ left: `${((BACK + 0.5) / SPAN) * 100}%` }} />
                {r > l && (
                  <span className={`pro-board__bar is-${st}`} style={{ left: `${(l / SPAN) * 100}%`, width: `${((r - l) / SPAN) * 100}%` }}>
                    <Icon name={ic} size="xs" /> {text}
                  </span>
                )}
              </span>
            </div>
          );
        })}
      </div>
      <StayDetail key={g.id} g={g} st={stateOf(g, today)} />
    </>
  );
}

/* The chosen guest, as in the approved mockup: left — the pet and the owner's checklist by day (icon per task, the time I ticked it);
   right — photo report, what the owner told me, write / check-out */
function StayDetail({ g, st }) {
  const f = useFmt();
  const d = useDash();
  const { t } = f;
  const owner = ownerOf(g.owner);
  const today = ymd(new Date());
  const days = g.shared && g.cl ? stayDays(g.from, g.to) : [];
  const [day, setDay] = useState(() => (days.includes(today) ? today : days[0] || today));
  const notIn = !g.inAt;
  const perDay = days.length > 0;
  const total = Math.max(1, daysBetween(g.from, g.to)) + 1;
  const dayN = Math.min(total, Math.max(1, daysBetween(g.from, today) + 1));
  // [id, doneAt|false, time, text]
  const rows = perDay
    ? [...itemsOn(g.cl.items, day)].sort((x, y) => (x.time || '99').localeCompare(y.time || '99'))
      .map((it) => [it.id, notIn ? false : g.cl.done?.[day]?.[it.id] || false, it.time, it.text])
    : g.checks.map((c) => [c[0], notIn ? false : c[1], c[2], c[3] ?? t('pro.check.' + c[0], { time: c[2] })]);
  const dayDone = (iso) => !notIn && (() => { const its = itemsOn(g.cl.items, iso); return its.length && its.every((it) => g.cl.done?.[iso]?.[it.id]); })();
  const locked = notIn || g.upcoming || (perDay && day > today);
  const toggle = (id, i) => (perDay ? d.toggleCheckOn(g, id, day) : d.toggleCheck(g.id, i));
  const onPhoto = (e) => { readImages(e.target.files, 1).then(([url]) => { if (url) d.photoReport(g, url); }); e.target.value = ''; };
  const doneN = rows.filter((r) => r[1]).length;
  const sub = st === 'now' || st === 'out'
    ? [g.breed, t('pro.care.day', { d: dayN, n: total }), t('pro.care.out', { date: f.shortDate(g.to) })]
    : [g.breed, `${f.shortDate(g.from)} → ${f.shortDate(g.to)}`, t('pro.stay.nights', { n: total - 1 })];
  return (
    <div className="pro-sd">
      <article className="card pro-sd__main">
        <header className="pro-sd__h">
          <img src={g.img} alt="" />
          <div><h2>{g.pet} {SPECIES_EMOJI[g.species] || ''}</h2><small>{sub.filter(Boolean).join(' · ')}</small></div>
          {owner.phone && <a className="pro-sd__ib" href={telHref(owner.phone)} title={owner.phone} aria-label={t('pro.care.call', { phone: owner.phone })}><Icon name="phone" size="sm" /></a>}
          <button type="button" className="pro-sd__ib" title={t('pro.care.write')} aria-label={t('pro.care.write')} onClick={() => d.messageOwner(g.owner, null)}><Icon name="message-circle" size="sm" /></button>
        </header>
        {st === 'arrive' && (
          <div className="pro-staydet__arrive">
            <span><Icon name="door-open" size="sm" /> {t('pro.stay.arriveQ', { pet: g.pet })}</span>
            <button type="button" className="btn btn--primary btn--sm" onClick={() => d.checkIn(g, f.shortDate(g.to))}><Icon name="check" size="sm" /> {t('pro.stay.arrived')}</button>
          </div>
        )}
        <p className="pro-sd__lbl"><Icon name="clipboard-check" size="xs" /> {t(g.shared ? 'pro.cl.fromOwner' : 'pro.care.progress', { done: doneN, total: rows.length })}</p>
        {perDay && days.length > 1 && (
          <div className="pro-sd__days" role="tablist">
            {days.map((iso, k) => (
              <button key={iso} type="button" role="tab" aria-selected={iso === day} onClick={() => setDay(iso)}
                className={`${iso === today ? 'is-today' : ''}${iso < today ? ' is-past' : ''}${dayDone(iso) ? ' is-done' : ''}`}>
                <small>{t('pro.cl.dayN', { n: k + 1 })}{dayDone(iso) && <i aria-hidden="true"><Icon name="check" size="xs" /></i>}</small><b>{iso === today ? t('ocal.today') : f.shortDate(iso)}</b>
              </button>
            ))}
          </div>
        )}
        <div className="pro-sd__list">
          {rows.map(([id, at, time, text], i) => {
            const k = kindOf(text);
            return (
              <button key={id} type="button" className={`pro-sd__task cl-k-${k}${at ? ' is-done' : ''}`} aria-pressed={!!at} disabled={locked} onClick={() => toggle(id, i)}>
                <span className="pro-sd__chk"><Icon name="check" size="xs" /></span>
                <span className="pro-sd__tm">{time || '—'}</span>
                <span className="pro-sd__ic"><Icon name={KIND_ICON[k]} size="sm" /></span>
                <span className="pro-sd__txt">{text}</span>
                {typeof at === 'string' && <small>{t('pro.sd.at', { time: at })}</small>}
              </button>
            );
          })}
          {!rows.length && <p className="muted" style={{ fontSize: '.8rem' }}>{t('pro.cl.noneDay')}</p>}
        </div>
        <p className="pro-sd__foot">
          {notIn || g.upcoming ? t(g.upcoming ? 'pro.cl.notYet' : 'pro.stay.notIn') : perDay && day > today ? t('pro.cl.future') : t('pro.cl.ownerSees')}
        </p>
      </article>
      <div className="pro-sd__side">
        <section className="card pro-sd__pane">
          <p className="pro-sd__lbl"><Icon name="images" size="xs" /> {t('pro.care.report')}</p>
          <div className="pro-sd__photos">
            {g.photos.map((src, i) => <img key={i} src={src} alt="" />)}
            <label className="pro-sd__add" title={t('pro.care.report')}>
              <Icon name="camera" /><input type="file" accept="image/*" hidden onChange={onPhoto} disabled={notIn} />
            </label>
          </div>
          {!g.photos.length && <p className="muted" style={{ fontSize: '.76rem', marginTop: '.5rem' }}>{t('pro.care.noPhotos')}</p>}
        </section>
        <section className="card pro-sd__pane">
          <p className="pro-sd__lbl"><Icon name="sticky-note" size="xs" /> {t('pro.sd.owner')}</p>
          <dl className="pro-sd__kv">
            <dt>{t('pro.sd.who')}</dt><dd>{owner.name}</dd>
            {owner.phone && <><dt>{t('pro.sd.phone')}</dt><dd><a href={telHref(owner.phone)}>{owner.phone}</a></dd></>}
            <dt>{t('pro.sd.dates')}</dt><dd>{f.shortDate(g.from)} → {f.shortDate(g.to)}</dd>
            {g.pricePerNight > 0 && <><dt>{t('pro.sd.night')}</dt><dd>{f.money2(g.pricePerNight)}</dd></>}
            {g.notes && <><dt>{t('pro.care.notes')}</dt><dd>{g.notes}</dd></>}
          </dl>
          {/* the two actions sit in the owner card: same size, half the width each */}
          <div className="pro-sd__acts">
            <button type="button" className="btn btn--sm pro-sd__msg" onClick={() => d.messageOwner(g.owner, null)}><Icon name="message-circle" size="sm" /> {t('pro.care.write')}</button>
            {notIn && g.offerId && d.openCancelBooking
              ? <button type="button" className="btn btn--sm btn--ghost-danger" onClick={() => d.openCancelBooking(g.offerId)}><Icon name="calendar-x" size="sm" /> {t('pro.bc.act')}</button>
              : <button type="button" className={`btn btn--sm ${today >= g.to ? 'btn--primary' : 'pro-sd__out'}`} disabled={notIn} onClick={() => { if (today < g.to && !window.confirm(t('pro.care.earlyQ', { pet: g.pet, date: f.shortDate(g.to) }))) return; d.checkout(g); }}><Icon name="log-out" size="sm" /> {t('pro.care.checkout')}</button>}
          </div>
        </section>
      </div>
    </div>
  );
}

/* full: the card in "In my care" (checklist, notes, photos, check-out) · compact: a short line on Today
   (pet, day x of y, how much of today's list is done → the full card); neither: the middle size (Calendar) */
export function GuestCard({ g, full, compact, bare }) {
  const f = useFmt();
  const d = useDash();
  const { t } = f;
  const owner = ownerOf(g.owner);
  const total = Math.max(1, daysBetween(g.from, g.to) + 1);
  const day = Math.min(total, Math.max(1, daysBetween(g.from, ymd(new Date())) + 1));
  // the owner's list over the whole stay: a day picker (today first); items for every day + the ones for that date
  const todayIso = ymd(new Date());
  const days = g.shared && g.cl ? stayDays(g.from, g.to) : [];
  const [clDay, setClDay] = useState(() => (days.includes(todayIso) ? todayIso : days[0] || todayIso));
  const perDay = full && days.length > 1;
  const notIn = bare && !g.inAt;
  const checks0 = perDay ? [...itemsOn(g.cl.items, clDay)].sort((x, y) => (x.time || '99').localeCompare(y.time || '99')).map((it) => [it.id, !!g.cl.done?.[clDay]?.[it.id], it.time, it.text, it.day]) : g.checks;
  const checks = notIn ? checks0.map((c) => [c[0], false, ...c.slice(2)]) : checks0;
  const dayDone = (iso) => { if (notIn) return false; const its = itemsOn(g.cl.items, iso); return its.length && its.every((it) => g.cl.done?.[iso]?.[it.id]); };
  const doneCount = checks.filter((c) => c[1]).length;
  // the stay has begun by the dates, but I haven't confirmed the pet is here: "not arrived yet" instead of "day 2 of 4"
  const waiting = !g.inAt && !g.upcoming && g.from <= ymd(new Date());

  const onPhoto = (e) => {
    readImages(e.target.files, 1).then(([url]) => { if (url) d.photoReport(g, url); });
    e.target.value = '';
  };

  return (
    <div className={`${bare ? 'pro-guest--bare' : full ? 'card card--line pro-panel' : 'pro-guest'}${waiting ? ' is-waiting' : ''}`}>
      {!bare && <div className="pro-guest__top">
        <img src={g.img} alt="" />
        <div style={{ flex: 1, minWidth: 0 }}>
          <p className="pro-guest__name">{g.pet} {SPECIES_EMOJI[g.species] || ''}</p>
          <p className="pro-guest__owner">{[g.breed, t('pro.care.owner', { name: owner.name })].filter(Boolean).join(' · ')}</p>
          {full && owner.phone && (
            <a className="pro-guest__phone" href={telHref(owner.phone)}><Icon name="phone" size="xs" /> {owner.phone}</a>
          )}
        </div>
        {!full && owner.phone && (
          <a className="icon-btn icon-btn--plain" href={telHref(owner.phone)} aria-label={t('pro.care.call', { phone: owner.phone })} title={owner.phone}>
            <Icon name="phone" size="sm" />
          </a>
        )}
        <button type="button" className="icon-btn icon-btn--plain" aria-label={t('pro.care.write')} title={t('pro.care.write')} onClick={() => d.messageOwner(g.owner, null)}>
          <Icon name="message-circle" size="sm" />
        </button>
      </div>}
      {bare && owner.phone && <a className="pro-guest__phone" href={telHref(owner.phone)}><Icon name="phone" size="xs" /> {owner.phone}</a>}

      {!bare && waiting && (
        <div className="pro-guest__wait">
          <span className="pill pill--amber"><Icon name="door-open" size="xs" /> {t('pro.stay.notYet')}</span>
          <small>{t(g.from < ymd(new Date()) ? 'pro.stay.since' : 'pro.stay.expToday', { date: f.shortDate(g.from) })}</small>
          {d.checkIn && <button type="button" className="btn btn--primary btn--xs" onClick={() => d.checkIn(g, f.shortDate(g.to))}><Icon name="check" size="xs" /> {t('pro.stay.arrived')}</button>}
        </div>
      )}
      {!bare && !waiting && <div className="pro-stay">
        <div className="pro-stay__row"><span>{t('pro.care.day', { d: day, n: total })}</span><span>{t('pro.care.out', { date: f.shortDate(g.to) })}</span></div>
        <div className="pro-stay__bar"><span style={{ width: `${Math.round((day / total) * 100)}%` }} /></div>
      </div>}

      {compact && !waiting && (
        <div className="pro-guest__sum">
          <span className={doneCount < g.checks.length ? '' : 'is-done'}>
            <Icon name={doneCount < g.checks.length ? 'clipboard-list' : 'check-check'} size="xs" /> {t('pro.care.progress', { done: doneCount, total: g.checks.length })}
          </span>
          {/* the last day: check out right here (Today), not only on the care board */}
          {g.to <= ymd(new Date()) && d.checkout
            ? <button type="button" className="btn btn--primary btn--xs" onClick={() => d.checkout(g)}><Icon name="log-out" size="xs" /> {t('pro.care.checkout')}</button>
            : <button type="button" className="btn btn--soft btn--xs" onClick={() => d.go('care')}>{t('pro.details')} <Icon name="arrow-right" size="xs" /></button>}
        </div>
      )}
      {!compact && g.shared && (
        <p className="pro-cl-head">
          <Icon name="clipboard-check" size="xs" /> {t('pro.cl.fromOwner')}
          {g.upcoming && <span className="pill pill--muted">{t('pro.cl.starts', { date: f.shortDate(g.from) })}</span>}
        </p>
      )}
      {/* checks: [key, done, time, text] — text is the owner's own wording; built-in ones are translated by key */}
      {perDay && (
        <div className="pro-cl-days" role="tablist">
          {days.map((iso, k) => (
            <button key={iso} type="button" role="tab" aria-selected={iso === clDay}
              className={`${iso === todayIso ? 'is-today' : ''}${iso > todayIso ? ' is-future' : ''}${iso < todayIso && !dayDone(iso) ? ' is-miss' : ''}${dayDone(iso) ? ' is-done' : ''}`} onClick={() => setClDay(iso)}>
              <small>{iso === todayIso ? t('ocal.today') : t('pro.cl.dayN', { n: k + 1 })}</small>
              <b>{f.shortDate(iso)}</b>
              {dayDone(iso) ? <Icon name="check" size="xs" /> : <i />}
            </button>
          ))}
        </div>
      )}
      {!compact && <div className={`pro-checks${g.shared ? ' pro-checks--list' : ''}`}>
        {checks.map(([key, on, time, text, only], i) => (
          <button key={key} type="button" className={`pro-check${key === 'meds' ? ' pro-check--alert' : ''}${only ? ' pro-check--once' : ''}`} aria-pressed={on}
            disabled={g.upcoming || (bare && !g.inAt) || (perDay && clDay > todayIso)} onClick={() => (perDay ? d.toggleCheckOn(g, key, clDay) : d.toggleCheck(g.id, i))}>
            <Icon name={key === 'meds' && !on ? 'pill' : 'check'} size="xs" />
            {text != null ? <>{time && <b className="pro-check__time">{time}</b>} <span>{text}</span>{only && <em className="pro-check__once">{t('pro.cl.onlyToday')}</em>}</> : t('pro.check.' + key, { time })}
          </button>
        ))}
        {perDay && !checks.length && <p className="muted" style={{ fontSize: '.8rem' }}>{t('pro.cl.noneDay')}</p>}
      </div>}
      {full && (
        <p className="muted" style={{ fontSize: '.75rem', marginTop: '.5rem' }}>
          {g.upcoming || (bare && !g.inAt) ? t(g.upcoming ? 'pro.cl.notYet' : 'pro.stay.notIn') : perDay && clDay > todayIso ? t('pro.cl.future') : t('pro.care.progress', { done: doneCount, total: checks.length })}
          {g.shared && !g.upcoming && <> · {t('pro.cl.ownerSees')}</>}
        </p>
      )}

      {full && g.notes && <div className="pro-note"><b><Icon name="notebook-pen" size="xs" /> {t('pro.care.notes')}</b>{g.notes}</div>}
      {full && (
        <div style={{ marginTop: '.75rem' }}>
          <p className="dash-label" style={{ marginBottom: 0 }}>{t('pro.care.photos')}</p>
          {g.photos.length
            ? <div className="pro-photos">{g.photos.map((src, i) => <img key={i} src={src} alt="" />)}</div>
            : <p className="muted" style={{ fontSize: '.8rem', marginTop: '.25rem' }}>{t('pro.care.noPhotos')}</p>}
        </div>
      )}

      {!compact && <div className="pro-guest__foot">
        <label className="btn btn--primary btn--xs" style={{ cursor: 'pointer' }}>
          <Icon name="camera" size="xs" /> {t('pro.care.report')}
          <input type="file" accept="image/*" hidden onChange={onPhoto} />
        </label>
        {full && (
          <>
            {bare && !g.inAt && g.offerId && d.openCancelBooking && <button type="button" className="btn btn--ghost-danger btn--xs" onClick={() => d.openCancelBooking(g.offerId)}><Icon name="calendar-x" size="xs" /> {t('pro.bc.act')}</button>}
            <button type="button" className="btn btn--soft btn--xs" onClick={() => d.messageOwner(g.owner, null)}><Icon name="message-circle" size="xs" /> {t('pro.care.write')}</button>
            <button type="button" className="btn btn--line btn--xs" disabled={bare && !g.inAt} onClick={() => { if (ymd(new Date()) < g.to && !window.confirm(t('pro.care.earlyQ', { pet: g.pet, date: f.shortDate(g.to) }))) return; d.checkout(g); }}><Icon name="log-out" size="xs" /> {t('pro.care.checkout')}</button>
          </>
        )}
      </div>}
    </div>
  );
}

const telHref = (phone) => 'tel:' + String(phone).replace(/[^\d+]/g, '');

export const stayIncludes = (g, iso) => toDate(iso) >= toDate(g.from) && toDate(iso) <= toDate(g.to);
