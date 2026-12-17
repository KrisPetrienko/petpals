/* Groomer helpers: price/duration maths, free slots, appointment card with the full status flow. */
import { useEffect, useRef, useState } from 'react';
import Icon from '../../components/Icon.jsx';
import { readImages, ymd } from '../../lib/utils.js';
import { useDash, useFmt } from '../dashboard/shared.jsx';
import { SPECIES_EMOJI, hhmm, ownerOf, capFirst } from '../provider/shared.jsx';
import { workRange } from './hours.js';
import VisitPanel, { useWhenHint } from '../provider/VisitPanel.jsx';

export const ACTIVE_ST = ['booked', 'arrived', 'inProgress', 'done', 'paid'];
export const STATUS_PILL = { booked: 'pill--muted', arrived: 'pill--secondary', inProgress: 'pill--accent', done: 'pill--amber', paid: 'pill--primary', noShow: 'pill--red' };

export const quote = (services, size, prices) => ({
  price: services.reduce((s, k) => s + (prices[k]?.price[size] || 0), 0),
  min: services.reduce((s, k) => s + (prices[k]?.min || 0), 0),
});
export const overlaps = (a, b) => a.start < b.end && b.start < a.end;

/* Free 60-min slots (every 30 min) within the day's working hours (see hours.js), from now on */
export function freeSlots(dateIso, appts, blocked, hours, stepMin = 30, lenMin = 60) {
  if (blocked.includes(dateIso)) return [];
  const r = workRange(hours, dateIso);
  if (!r) return [];
  const out = [];
  for (let start = r.open; start.getTime() + lenMin * 60e3 <= r.close.getTime(); start = new Date(start.getTime() + stepMin * 60e3)) {
    const slot = { start, end: new Date(start.getTime() + lenMin * 60e3) };
    if (start < new Date()) continue;
    if (appts.some((a) => ACTIVE_ST.includes(a.status) && overlaps(a, slot))) continue;
    out.push(start);
  }
  return out;
}

export function useSvcLabel() {
  const d = useDash();
  return (keys) => keys.map(d.grSvc).join(' + ');
}

/* One appointment with its actions; layout: 'row' (timeline) or 'panel' (calendar details) */
export function ApptCard({ a, layout = 'row' }) {
  const f = useFmt();
  const d = useDash();
  const svcLabel = useSvcLabel();
  const { t } = f;
  const c = d.clients[a.client];
  if (!c) return null;
  const owner = ownerOf(c.owner);
  const mins = Math.round((a.end - a.start) / 60e3);
  const isToday = ymd(a.start) === ymd(new Date());
  const closed = a.status === 'paid' || a.status === 'noShow';

  const photo = (kind) => (e) => {
    readImages(e.target.files, 1).then(([url]) => { if (url) d.setPhoto(a, kind, url); });
    e.target.value = '';
  };

  return (
    <div className={`pro-job gr-appt${closed ? ' pro-job--done' : ''}${a.status === 'inProgress' || a.status === 'arrived' ? ' pro-job--now' : ''}`}>
      <img src={c.img} alt="" />
      <div className="pro-job__body">
        <p className="pro-job__title">
          {c.pet} {SPECIES_EMOJI[c.species] || ''}
          <span className={`pill ${STATUS_PILL[a.status]}`} style={{ fontSize: '.65rem' }}>{t('gr.st.' + a.status)}</span>
          {c.allergies && <span className="pill pill--red" style={{ fontSize: '.65rem' }}><Icon name="alert-triangle" size="xs" /> {c.allergies}</span>}
        </p>
        <p className="pro-meta">
          <span><Icon name="scissors" size="xs" />{svcLabel(a.services)}</span>
          <span><Icon name="clock" size="xs" />{!isToday && `${f.shortDate(ymd(a.start))}, `}{hhmm(a.start)}–{hhmm(a.end)} · {t('gr.min', { n: mins })}</span>
          <span><Icon name="user-round" size="xs" />{owner.name}</span>
          <span><Icon name="wallet" size="xs" />{f.money(a.price)}</span>
        </p>
        {a.note && <p className="pro-req__note" style={{ marginTop: '.25rem' }}>📝 {a.note}</p>}
        {(a.photos.before || a.photos.after) && (
          <div className="gr-ba">
            {a.photos.before && <figure><img src={a.photos.before} alt="" /><figcaption>{t('gr.before')}</figcaption></figure>}
            {a.photos.after && <figure><img src={a.photos.after} alt="" /><figcaption>{t('gr.after')}</figcaption></figure>}
          </div>
        )}
      </div>
      {a.status === 'inProgress' && <span className="pro-timer" data-started={a.startedAt}>{d.elapsed(a.startedAt)}</span>}

      {/* one clear next step for the status (+ the photo that belongs to it); everything else under "⋯" */}
      <div className="pro-job__actions gr-appt__actions" style={layout === 'panel' ? { paddingLeft: 0 } : undefined}>
        {a.status === 'booked' && ymd(a.start) === ymd(new Date()) && <button type="button" className="btn btn--primary btn--xs" onClick={() => d.setStatus(a, 'arrived')}><Icon name="log-in" size="xs" /> {t('gr.act.arrived')}</button>}
        {a.status === 'arrived' && (
          <>
            <button type="button" className="btn btn--primary btn--xs" onClick={() => d.setStatus(a, 'inProgress')}><Icon name="play" size="xs" /> {t('gr.act.start')}</button>
            {!a.photos.before && <PhotoBtn label={t('gr.act.before')} onChange={photo('before')} />}
          </>
        )}
        {a.status === 'inProgress' && (
          <>
            <button type="button" className="btn btn--primary btn--xs" onClick={() => d.setStatus(a, 'done')}><Icon name="check" size="xs" /> {t('gr.act.finish')}</button>
            {!a.photos.after && <PhotoBtn label={t('gr.act.after')} onChange={photo('after')} />}
          </>
        )}
        {a.status === 'done' && <button type="button" className="btn btn--primary btn--xs" onClick={() => d.setStatus(a, 'paid')}><Icon name="credit-card" size="xs" /> {a.offerId ? t('gr.act.closeOnline') : `${t('gr.act.paid')} · ${f.money(a.price)}`}</button>}
        {closed && <button type="button" className="btn btn--soft btn--xs" onClick={() => d.rebook(a)}><Icon name="repeat" size="xs" /> {t('gr.act.rebook', { n: d.salon?.rebookWeeks || 6 })}</button>}
        {a.reminded && a.status === 'booked' && <span className="gr-appt__sent"><Icon name="check-check" size="xs" /> {t('gr.reminded')}</span>}
        <MoreMenu label={t('gr.act.more')}>
          {!closed && <button type="button" onClick={() => d.openAppt({ id: a.id })}><Icon name="pencil" size="xs" /> {t('gr.act.edit')}</button>}
          {a.status === 'booked' && !a.reminded && a.start > new Date() && <button type="button" onClick={() => d.remind(a)}><Icon name="bell-ring" size="xs" /> {t('gr.act.remind')}</button>}
          {['booked', 'arrived'].includes(a.status) && <button type="button" onClick={() => d.setStatus(a, 'noShow')}><Icon name="x-circle" size="xs" /> {t('gr.act.noShow')}</button>}
          {['arrived', 'inProgress', 'done'].includes(a.status) && <PhotoBtn plain label={a.photos.before ? t('gr.act.beforeAgain') : t('gr.act.before')} onChange={photo('before')} />}
          {['inProgress', 'done', 'paid'].includes(a.status) && <PhotoBtn plain label={a.photos.after ? t('gr.act.afterAgain') : t('gr.act.after')} onChange={photo('after')} />}
          {(a.photos.before || a.photos.after) && !d.isOffline(c.owner) && <button type="button" onClick={() => d.sendPhotos(a)}><Icon name="send" size="xs" /> {t('gr.act.send')}</button>}
          <a href={`tel:${(c.phone || '').replace(/\s/g, '')}`}><Icon name="phone" size="xs" /> {t('gr.act.call')}</a>
          {!d.isOffline(c.owner) && <button type="button" onClick={() => d.messageOwner(c.owner, a.id)}><Icon name="message-circle" size="xs" /> {t('gr.act.message')}</button>}
          <button type="button" onClick={() => { d.setSelClient(a.client); d.go('clients'); }}><Icon name="paw-print" size="xs" /> {t('gr.act.client')}</button>
          {a.offerId && a.status === 'booked' && <button type="button" className="gr-more__danger" onClick={() => d.openCancelBooking(a.offerId)}><Icon name="calendar-x" size="xs" /> {t('pro.bc.act')}</button>}
        </MoreMenu>
      </div>
    </div>
  );
}

/* "⋯" — the card's less frequent actions in a small menu (closes on a click outside or Escape) */
export function MoreMenu({ label, children }) {
  const [open, setOpen] = useState(false);
  const ref = useRef(null);
  useEffect(() => {
    if (!open) return undefined;
    const off = (e) => { if (!ref.current?.contains(e.target)) setOpen(false); };
    const esc = (e) => { if (e.key === 'Escape') setOpen(false); };
    document.addEventListener('click', off); document.addEventListener('keydown', esc);
    return () => { document.removeEventListener('click', off); document.removeEventListener('keydown', esc); };
  }, [open]);
  return (
    <div className="gr-more" ref={ref}>
      <button type="button" className="btn btn--ghost btn--xs gr-more__btn" aria-haspopup="menu" aria-expanded={open} aria-label={label} title={label} onClick={() => setOpen((x) => !x)}>
        <Icon name="ellipsis" size="sm" />
      </button>
      {open && <div className="gr-more__list" role="menu" onClick={(e) => { if (e.target.closest('button, a')) setOpen(false); }}>{children}</div>}
    </div>
  );
}

export function PhotoBtn({ label, onChange, plain = false }) {
  return (
    <label className={plain ? 'gr-more__item' : 'btn btn--soft btn--xs'} style={{ cursor: 'pointer' }}>
      <Icon name="camera" size="xs" /> {label}
      <input type="file" accept="image/*" hidden onChange={onChange} />
    </label>
  );
}

/* Archive ("trash") for client / student cards — shared by the groomer and the trainer.
   ArchiveItem: the ⋯ menu entry; a card with future bookings can't go (they would be left without a client).
   ArchivedBanner: on an archived card — restore, or delete for good after a second, explicit confirmation. */
export function ArchiveItem({ t, pet, upcoming = [], fmtDate, onArchive, toast }) {
  return (
    <button type="button" role="menuitem" className="gr-more__item"
      onClick={() => (upcoming.length ? toast(t('arc.blocked', { pet, dates: upcoming.slice(0, 3).map(fmtDate).join(', ') })) : onArchive())}>
      <Icon name="archive" size="xs" /> {t('arc.move')}
    </button>
  );
}

export function ArchivedBanner({ t, pet, date, onRestore, onDelete }) {
  const [ask, setAsk] = useState(false);
  return (
    <div className={`arc-banner${ask ? ' is-ask' : ''}`} role={ask ? 'alertdialog' : undefined} aria-live="polite">
      <span className="arc-banner__ic"><Icon name={ask ? 'trash-2' : 'archive'} /></span>
      <div style={{ flex: 1, minWidth: 0 }}>
        <b>{ask ? t('arc.confirmT', { pet }) : t('arc.banner', { date })}</b>
        <p>{ask ? t('arc.confirm') : t('arc.lead')}</p>
      </div>
      <div className="arc-banner__acts">
        {ask ? (
          <>
            <button type="button" className="btn btn--line btn--sm" onClick={() => setAsk(false)}>{t('dash.cancel')}</button>
            <button type="button" className="btn btn--danger btn--sm" onClick={onDelete}><Icon name="trash-2" size="sm" /> {t('arc.yes')}</button>
          </>
        ) : (
          <>
            <button type="button" className="btn btn--primary btn--sm" onClick={onRestore}><Icon name="rotate-ccw" size="sm" /> {t('arc.restore')}</button>
            <button type="button" className="btn btn--ghost-danger btn--sm" onClick={() => setAsk(true)}><Icon name="trash-2" size="sm" /> {t('arc.delete')}</button>
          </>
        )}
      </div>
    </div>
  );
}

/* The picked appointment in the week's side panel (Calendar): VisitPanel with the salon's actions */
export function ApptPanel({ a }) {
  const f = useFmt();
  const d = useDash();
  const svcLabel = useSvcLabel();
  const hint = useWhenHint();
  const { t } = f;
  const c = d.clients[a.client];
  if (!c) return null;
  const owner = ownerOf(c.owner);
  const mins = Math.round((a.end - a.start) / 60e3);
  const closed = a.status === 'paid' || a.status === 'noShow';
  const late = a.status === 'booked' && a.start < new Date();
  const isToday = ymd(a.start) === ymd(new Date()); // «Клиент пришёл» only on the day of the visit (as the trainer's «Начать»)
  const photo = (kind) => (e) => {
    readImages(e.target.files, 1).then(([url]) => { if (url) d.setPhoto(a, kind, url); });
    e.target.value = '';
  };
  const wd = capFirst(new Intl.DateTimeFormat(f.locale, { weekday: 'short' }).format(a.start));
  const main = a.status === 'booked'
    ? (late && a.end < new Date()
      ? <button type="button" className="btn btn--soft" onClick={() => d.setStatus(a, 'noShow')}><Icon name="user-x" size="sm" /> {t('gr.act.noShow')}</button>
      : <button type="button" className={`btn ${isToday ? 'btn--primary' : 'btn--soft'}`} disabled={!isToday} onClick={() => d.setStatus(a, 'arrived')}><Icon name="log-in" size="sm" /> {t('gr.act.arrived')}</button>)
    : a.status === 'arrived' ? <button type="button" className="btn btn--primary" onClick={() => d.setStatus(a, 'inProgress')}><Icon name="play" size="sm" /> {t('gr.act.start')}</button>
    : a.status === 'inProgress' ? <button type="button" className="btn btn--primary" onClick={() => d.setStatus(a, 'done')}><Icon name="check" size="sm" /> {t('gr.act.finish')}</button>
    : a.status === 'done' ? <button type="button" className="btn btn--primary" onClick={() => d.setStatus(a, 'paid')}><Icon name="credit-card" size="sm" /> {a.offerId ? t('gr.act.closeOnline') : `${t('gr.act.paid')} · ${f.money(a.price)}`}</button>
    : <button type="button" className="btn btn--soft" onClick={() => d.rebook(a)}><Icon name="repeat" size="sm" /> {t('gr.act.rebook', { n: d.salon?.rebookWeeks || 6 })}</button>;
  const past = (c.history || []).filter((h) => h.date !== ymd(a.start) || (a.offerId && h.offerId !== a.offerId)).slice(0, 3);
  const hasPhotos = a.photos.before || a.photos.after;
  return (
    <VisitPanel
      img={c.img} kind={t('vp.kind.groom')} title={`${c.pet} ${SPECIES_EMOJI[c.species] || ''}`}
      sub={[c.breed, c.size && t('gr.size.' + c.size)].filter(Boolean).join(' · ')}
      status={{ label: t('gr.st.' + a.status), cls: STATUS_PILL[a.status] }}
      when={`${wd}, ${f.shortDate(ymd(a.start))} · ${hhmm(a.start)}–${hhmm(a.end)}`}
      whenSub={a.status === 'inProgress' && a.startedAt ? `${capFirst(t('vp.now'))} · ${d.elapsed(a.startedAt)}` : `${t('gr.min', { n: mins })} · ${hint(a.start, a.end)}`}
      main={main}
      mainHint={a.status === 'booked' && !isToday && !late ? t('vp.arrivedHint') + (a.reminded ? ` · ✓ ${t('gr.reminded')}` : '') : a.reminded && a.status === 'booked' ? `✓ ${t('gr.reminded')}` : null}
      quick={[
        c.phone ? { icon: 'phone', label: t('vp.call'), href: `tel:${c.phone.replace(/\s/g, '')}` } : null,
        d.isOffline(c.owner) ? null : { icon: 'message-circle', label: t('vp.write'), onClick: () => d.messageOwner(c.owner, a.id) },
        closed ? { icon: 'paw-print', label: t('vp.card'), onClick: () => { d.setSelClient(a.client); d.go('clients'); } }
          : { icon: 'repeat', label: t('vp.rebook'), onClick: () => d.rebook(a) },
      ].filter(Boolean)}
      alerts={[{ title: t('gr.allergies'), text: c.allergies }]}
      owner={{ name: owner.name, img: owner.img, phone: c.phone }}
      rows={[
        ...a.services.map((k) => ({ icon: 'scissors', label: svcLabel([k]) })),
        { icon: 'wallet', label: `${t('vp.total')} · ${a.offerId ? t('vp.viaPP') : t('vp.onSite')}`, value: f.money(a.price), strong: true },
      ]}
      extra={(hasPhotos || ['arrived', 'inProgress', 'done'].includes(a.status)) && (
        <div className="vp__note">
          {hasPhotos && (
            <div className="vp__ba">
              {a.photos.before && <figure><img src={a.photos.before} alt="" /><figcaption>{t('gr.before')}</figcaption></figure>}
              {a.photos.after && <figure><img src={a.photos.after} alt="" /><figcaption>{t('gr.after')}</figcaption></figure>}
            </div>
          )}
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: '.4rem', marginTop: hasPhotos ? '.5rem' : 0 }}>
            {a.status === 'arrived' && <PhotoBtn label={a.photos.before ? t('gr.act.beforeAgain') : t('gr.act.before')} onChange={photo('before')} />}
            {['inProgress', 'done'].includes(a.status) && <PhotoBtn label={a.photos.after ? t('gr.act.afterAgain') : t('gr.act.after')} onChange={photo('after')} />}
            {hasPhotos && <button type="button" className="btn btn--soft btn--xs" onClick={() => d.sendPhotos(a)}><Icon name="send" size="xs" /> {t('gr.act.send')}</button>}
          </div>
        </div>
      )}
      notes={[{ title: t('gr.notes'), text: [a.note, c.memo].filter(Boolean).join('\n') }]}
      history={{ title: t('vp.history'), items: past.map((h) => ({ label: svcLabel(h.services || []), date: f.shortDate(h.date) })) }}
      foot={[
        !closed && { icon: 'pencil', label: t('gr.act.edit'), onClick: () => d.openAppt({ id: a.id }) },
        a.status === 'booked' && !a.reminded && a.start > new Date() && { icon: 'bell-ring', label: t('gr.act.remind'), onClick: () => d.remind(a) },
        ['booked', 'arrived'].includes(a.status) && !(late && a.end < new Date()) && { icon: 'user-x', label: t('gr.act.noShow'), onClick: () => d.setStatus(a, 'noShow'), danger: true },
        a.offerId && a.status === 'booked' && { icon: 'calendar-x', label: t('pro.bc.act'), onClick: () => d.openCancelBooking(a.offerId), danger: true },
      ]}
      onClose={() => d.setSelAppt(null)}
    />
  );
}
