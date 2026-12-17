/* Time buttons inside a chat message (lib/slots.js) — the same message looks different on each side:
   - the salon's times (extra.slots): the owner taps one → confirm & freeze (ConfirmPayModal with that time);
     the salon sees them as a quiet list. Old lists (newer times were sent) and past times are disabled.
   - the owner's pick (extra.pick): the salon sees it checked against its schedule right now (free / taken) with
     "Confirm booking" and "Offer other times"; the owner sees "waiting for the salon" → "confirmed".
   Side: the salon's cabinet has d.confirmPick, the owner's dashboard d.acceptOffer. */
import Icon from './Icon.jsx';
import { byDay, pickOf, sameStart, slotTime } from '../lib/slots.js';
import { useDash, useFmt } from '../pages/dashboard/shared.jsx';

const asSlot = (s) => ({ start: new Date(s.start), end: new Date(s.end) });

export default function ChatSlots({ extra, conv }) {
  const f = useFmt();
  const d = useDash();
  const { t } = f;
  const pro = !!(d.confirmPick || d.markSeen); // any provider cabinet (salon, trainer)
  const o = (pro ? d.myOffers : d.offersAll)?.find((x) => x.id === conv.offerId);
  if (!o) return null;
  const day = (s) => `${new Intl.DateTimeFormat(f.locale, { weekday: 'short', day: 'numeric', month: 'short' }).format(s.start)}, ${slotTime(s).slice(0, 5)}`;

  /* ---------- the salon's times ---------- */
  if (extra.slots) {
    const list = extra.slots.map(asSlot);
    // only the latest list of the offer can be used; a pick is waiting / the booking is made → read only
    const current = o.slots?.length && sameStart(o.slots[0], extra.slots[0]) && o.slots.length === extra.slots.length;
    const pick = pickOf(o);
    const booked = o.status === 'accepted' ? { start: new Date(`${o.from}T${String(o.time).slice(0, 5)}`) } : null;
    const usable = !pro && current && ['pending', 'invited'].includes(o.status) && !pick;
    return (
      <div className="chat-slots">
        <p className="chat-slots__h"><Icon name="clock" size="xs" /> {pro ? t('slot.proWait') : usable ? t('slot.ownerPick') : t('slot.list')}</p>
        {byDay(list).map((g) => (
          <div key={g.iso} className="chat-slots__day">
            <span>{f.shortDate(g.iso)} <small>{new Intl.DateTimeFormat(f.locale, { weekday: 'short' }).format(new Date(g.iso + 'T12:00'))}</small></span>
            <div>
              {g.times.map((s) => {
                const chosen = sameStart(pick, s) || sameStart(booked, s);
                return (
                  <button key={+s.start} type="button" className={`slot-chip${chosen ? ' is-chosen' : ''}`} aria-pressed={chosen}
                    disabled={!usable || s.start <= new Date()} onClick={() => (o.status === 'invited' ? d.pickInviteTime(o, s) : d.openModal({ payConfirm: o.id, slot: s }))}>
                    {slotTime(s).slice(0, 5)}
                  </button>
                );
              })}
            </div>
          </div>
        ))}
        {/* none of these fit: the salon's whole calendar, weeks ahead */}
        {usable && o.svc === 'grooming' && (
          <button type="button" className="btn btn--soft btn--xs chat-slots__cal" onClick={() => d.openModal({ pickTime: o.id })}>
            <Icon name="calendar-days" size="xs" /> {t('slot.openCal')}
          </button>
        )}
      </div>
    );
  }

  /* ---------- the owner's pick ---------- */
  if (extra.pick) {
    const s = asSlot(extra.pick);
    const waiting = ['pending', 'invited'].includes(o.status) && sameStart(o.pick, s);
    const done = o.status === 'accepted' && o.from === s.start.toISOString().slice(0, 10) && String(o.time).slice(0, 5) === slotTime(s).slice(0, 5);
    // the salon sees right now whether that time is still free
    const salon = !!d.confirmPick; // only the salon confirms a pick here; another cabinet just shows it
    const problem = salon && waiting ? d.checkSlot(s.start, s.end, { jobId: o.jobId }) : null;
    return (
      <div className={`chat-pick${done ? ' is-done' : ''}`}>
        <b><Icon name="calendar-check" size="xs" /> {day(s)}–{slotTime(s).slice(6)}</b>
        {done && <span className="chat-pick__st is-ok"><Icon name="check-check" size="xs" /> {t('slot.confirmed')}</span>}
        {!done && !waiting && <span className="chat-pick__st">{t(o.status === 'cancelled' ? 'slot.cancelled' : 'slot.replaced')}</span>}
        {waiting && !salon && <span className="chat-pick__st"><Icon name="hourglass" size="xs" /> {t('slot.waitSalon')}</span>}
        {waiting && salon && (
          <>
            <span className={`chat-pick__st ${problem ? 'is-bad' : 'is-ok'}`}><Icon name={problem ? 'x-circle' : 'check'} size="xs" /> {problem ? t('slot.nowTaken') : t('slot.nowFree')}</span>
            <div className="chat-pick__acts">
              <button type="button" className="btn btn--primary btn--xs" disabled={!!problem} onClick={() => d.confirmPick(o)}><Icon name="check" size="xs" /> {t('slot.confirm')}</button>
              {o.status === 'invited' && d.askOwnerPick
                ? <button type="button" className="btn btn--soft btn--xs" onClick={() => d.askOwnerPick(o)}><Icon name="calendar-clock" size="xs" /> {t('inv.busy.again')}</button>
                : <button type="button" className="btn btn--soft btn--xs" onClick={() => d.openPropose(o)}><Icon name="clock" size="xs" /> {t('slot.proposeAgain')}</button>}
            </div>
          </>
        )}
      </div>
    );
  }
  return null;
}
