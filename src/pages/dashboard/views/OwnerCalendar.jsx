/* Overview → "My calendar": a week strip (dots = what happens that day) and the chosen day's plan —
   whom to take where and when (or who comes to me), with the address, a route and the chat.
   Built from my booked requests (confirmed / picked) and my booked vet visits:
     at the provider (boarding, a salon, training at the trainer's, the clinic) → "Take Bruno to …" (and "Pick up" when a stay ends)
     at my home (walks, home visits, a mobile groomer) → "… comes to you" */
import { useMemo, useState } from 'react';
import Icon from '../../../components/Icon.jsx';
import { proById } from '../../../lib/pros.js';
import { routeUrl } from '../../../lib/geo.js';
import { ls } from '../../../lib/utils.js';
import { ymd } from '../../../lib/utils.js';
import { useMyVetCases } from '../vet/VetCases.jsx';
import { useDash, useFmt } from '../shared.jsx';

const BOOKED = ['confirmed', 'picked', 'awaiting'];
const AT_HOME = (r) => r.where === 'home' || r.svc === 'sitting' || r.svc === 'walking';
const hm = (s) => String(s || '').slice(0, 5);
const startOfWeek = (d) => { const x = new Date(d); x.setHours(0, 0, 0, 0); x.setDate(x.getDate() - ((x.getDay() + 6) % 7)); return x; };

export function useEvents() {
  const d = useDash();
  const vet = useMyVetCases();
  return useMemo(() => {
    const out = [];
    const petImg = (name) => d.pets.find((p) => p.name === name)?.photos?.find((x) => x) || null;
    d.requests.filter((r) => BOOKED.includes(r.status) && r.from).forEach((r) => {
      const pro = r.pro?.id ? proById(r.pro.id) : null;
      const who = { name: pro?.name || r.pro?.name || '', img: pro?.img || r.pro?.img || null };
      const base = { id: r.id, pet: r.pet, petImg: petImg(r.pet), svc: r.svc, who, conv: r.offerId ? 'm-' + r.offerId : null,
        address: pro?.address || '', geo: pro?.geo || null };
      const [t1, t2] = String(r.time || '').split(/[–-]/).map((x) => x.trim());
      if (AT_HOME(r)) {
        // someone comes to me — every day of the request
        for (let x = new Date(r.from + 'T00:00'); ymd(x) <= (r.to || r.from); x.setDate(x.getDate() + 1)) {
          out.push({ ...base, key: `${r.id}-${ymd(x)}`, day: ymd(x), time: hm(t1), kind: 'comes', address: '' });
        }
      } else if (r.svc === 'boarding' && r.to && r.to !== r.from) {
        out.push({ ...base, key: `${r.id}-in`, day: r.from, time: hm(t1), kind: 'drop' });
        out.push({ ...base, key: `${r.id}-out`, day: r.to, time: hm(t2) || hm(t1), kind: 'pickup' });
      } else {
        out.push({ ...base, key: `${r.id}-go`, day: r.from, time: hm(t1), end: hm(t2), kind: 'take' });
      }
    });
    vet.filter((c) => ['booked', 'now'].includes(c.status) && c.booking?.slot).forEach((c) => {
      const at = new Date(c.booking.slot);
      const pro = proById(c.clinicId);
      out.push({ key: 'vet-' + c.id, vetCase: c.id, day: ymd(at), time: `${String(at.getHours()).padStart(2, '0')}:${String(at.getMinutes()).padStart(2, '0')}`,
        kind: 'vet', pet: c.pet.name, petImg: c.pet.img, svc: 'vetVisit', who: { name: c.clinic, img: pro?.img || null }, address: pro?.address || '', geo: pro?.geo || null });
    });
    return out.sort((a, b) => (a.day + (a.time || '99')).localeCompare(b.day + (b.time || '99')));
  }, [d.requests, d.pets, vet]);
}

export const KIND_ICON = { take: 'car', drop: 'car', pickup: 'hand-heart', comes: 'house', vet: 'stethoscope' };

export default function OwnerCalendar() {
  const f = useFmt();
  const d = useDash();
  const { t } = f;
  const events = useEvents();
  const todayIso = ymd(new Date());
  const [week, setWeek] = useState(() => startOfWeek(new Date()));
  const [sel, setSel] = useState(todayIso);
  const days = Array.from({ length: 7 }, (_, i) => { const x = new Date(week); x.setDate(x.getDate() + i); return ymd(x); });
  const byDay = (iso) => events.filter((e) => e.day === iso);
  const list = byDay(sel);
  const next = events.find((e) => e.day > sel);
  const shift = (n) => { const x = new Date(week); x.setDate(x.getDate() + 7 * n); setWeek(x); setSel(n === 0 ? todayIso : ymd(x)); };
  const jump = (iso) => { setWeek(startOfWeek(new Date(iso + 'T00:00'))); setSel(iso); };
  const range = `${f.shortDate(days[0])} – ${f.shortDate(days[6])}`;
  // folded: one line — the next thing to do and how many more this week; remembered per account
  const foldKey = `petpals:u:${d.uid}:calFolded`;
  const [folded, setFolded] = useState(() => ls.get(foldKey, true)); // folded until the owner opens it
  const toggle = () => setFolded((x) => { ls.set(foldKey, !x); return !x; });
  const now = new Date();
  const nowHm = `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;
  const upcoming = events.filter((e) => e.day > todayIso || (e.day === todayIso && (!e.time || e.time >= nowHm)));
  const soon = upcoming[0];
  const weekLeft = upcoming.filter((e) => e.day <= ymd(new Date(now.getTime() + 6 * 864e5))).length;
  const tomorrowIso = ymd(new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1));
  const whenOf = (e) => `${e.day === todayIso ? t('ocal.today') : e.day === tomorrowIso ? t('pro.stay.tomorrow') : f.shortDate(e.day)}${e.time ? ', ' + e.time : ''}`;

  return (
    <section className={`ocal${folded ? ' is-folded' : ''}`} aria-labelledby="ocalTitle">
      <div className="ocal__head">
        <button type="button" className="ocal__toggle" aria-expanded={!folded} onClick={toggle}>
          <span className="ocal__tile"><Icon name="calendar-days" size="sm" /></span>
          <span className="ocal__titles">
            <h2 id="ocalTitle">{t('ocal.title')}</h2>
            <small>{soon ? <><i className={'k-' + soon.kind} /> <b>{whenOf(soon)}</b> · {t('ocal.k.' + soon.kind, { pet: soon.pet, name: soon.who.name || t('ocal.pro') })}{weekLeft > 1 && <span className="ocal__more">{t('ocal.moreWeek', { n: weekLeft - 1 })}</span>}</> : t('ocal.nothing')}</small>
          </span>
        </button>
        <div className="ocal__nav" hidden={folded}>
          <button type="button" className="ocal__arrow" aria-label={t('ocal.prev')} onClick={() => shift(-1)}><Icon name="chevron-left" size="sm" /></button>
          <button type="button" className="ocal__range" onClick={() => shift(0)} title={t('ocal.today')}>{range}</button>
          <button type="button" className="ocal__arrow" aria-label={t('ocal.next')} onClick={() => shift(1)}><Icon name="chevron-right" size="sm" /></button>
        </div>
        <button type="button" className="ocal__fold" aria-expanded={!folded} onClick={toggle}>
          {t(folded ? 'ocal.show' : 'ocal.hide')} <Icon name="chevron-down" size="sm" className="ocal__chev" />
        </button>
      </div>

      <div className="ocal__body"><div className="ocal__inner">
        <div className="ocal__week" role="tablist">
          {days.map((iso) => {
            const ev = byDay(iso);
            const dt = new Date(iso + 'T00:00');
            return (
              <button key={iso} type="button" role="tab" aria-selected={iso === sel}
                className={`ocal__day${ev.length ? ' has-ev' : ''}${iso === sel ? ' is-sel' : ''}${iso === todayIso ? ' is-today' : ''}${iso < todayIso ? ' is-past' : ''}`} onClick={() => setSel(iso)}>
                <small>{iso === todayIso ? t('ocal.today') : new Intl.DateTimeFormat(f.locale, { weekday: 'short' }).format(dt)}</small>
                <b>{dt.getDate()}</b>
                {ev.length > 0 && <em className="ocal__n">{ev.length}</em>}
              </button>
            );
          })}
        </div>

        <div className="ocal__plan">
          {list.length ? list.map((e) => (
            <div key={e.key} className={`ocal__ev k-${e.kind}`}>
              <span className="ocal__time">{e.time || '·'}</span>
              <span className="ocal__line"><i /></span>
              <div className="ocal__what">
                <b><Icon name={KIND_ICON[e.kind]} size="xs" /> {t('ocal.k.' + e.kind, { pet: e.pet, name: e.who.name || t('ocal.pro') })}</b>
                <small>{[e.kind !== 'comes' && e.who.name, f.svcName(e.svc), e.kind === 'comes' ? t('ocal.atHome') : e.address].filter(Boolean).join(' · ')}</small>
              </div>
              <div className="ocal__acts">
                {e.kind !== 'comes' && (e.address || e.geo) && <a className="ocal__btn" href={routeUrl(e.address, e.geo)} target="_blank" rel="noreferrer" aria-label={t('ocal.route')} title={t('ocal.route')}><Icon name="navigation" size="xs" /></a>}
                {e.vetCase ? <button type="button" className="ocal__btn" aria-label={t('ocal.open')} title={t('ocal.open')} onClick={() => d.openModal({ vetCase: e.vetCase })}><Icon name="arrow-right" size="xs" /></button>
                  : e.conv && <button type="button" className="ocal__btn" aria-label={t('ocal.chat')} title={t('ocal.chat')} onClick={() => { d.go('messages'); setTimeout(() => d.openConv(e.conv), 0); }}><Icon name="message-circle" size="xs" /></button>}
              </div>
            </div>
          )) : (
            <p className="ocal__empty">
              {t('ocal.free')}
              {next && <button type="button" className="link-btn" onClick={() => jump(next.day)}>{t('ocal.nextOn', { date: f.shortDate(next.day) })} <Icon name="arrow-right" size="xs" /></button>}
            </p>
          )}
        </div>
      </div></div>
    </section>
  );
}
