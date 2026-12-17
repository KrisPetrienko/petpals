/* The card inside the first message of a direct job offer ("the owner offers you this job").
   Provider: what, when, for whom, where it stands (new / seen / accepted …) and "Open the request" → Requests, that offer.
   Owner: the same card, read-only — it shows the answer. */
import Icon from './Icon.jsx';
import { useDash, useFmt } from '../pages/dashboard/shared.jsx';

const PILL = { invited: 'pill--amber', accepted: 'pill--accent', declined: 'pill--muted', expired: 'pill--muted', cancelled: 'pill--red' };

export default function ChatInvite({ id }) {
  const f = useFmt();
  const d = useDash();
  const { t } = f;
  const pro = !!d.markSeen; // the provider's cabinet (it tracks which direct offers were opened)
  const x = pro ? d.myOffers?.find((o) => o.id === id) : d.marketOffer?.(id);
  if (!x) return null;
  const fresh = pro && x.status === 'invited' && !d.seenInv?.includes(x.id);
  const st = x.status === 'invited' ? (pro ? (fresh ? 'new' : 'seen') : 'wait') : x.status;
  const when = [x.from && (x.to && x.to !== x.from ? f.dateRange(x.from, x.to) : f.shortDate(x.from)), x.time && String(x.time).slice(0, 11)].filter(Boolean).join(' · ');
  return (
    <div className={`chat-inv${fresh ? ' is-new' : ''}`}>
      <div className="chat-inv__top">
        {x.petImg && <img src={x.petImg} alt="" />}
        <span><b>{f.svcName(x.svc)} · {x.pet}</b><small>{when}</small></span>
        <span className={`pill ${PILL[x.status] || 'pill--muted'}`}>{t('inv.chat.st.' + st)}</span>
      </div>
      {pro && (
        <button type="button" className="btn btn--primary btn--xs chat-inv__go" onClick={() => d.openInvite(x.id)}>
          <Icon name="inbox" size="xs" /> {t(x.status === 'invited' ? 'inv.chat.open' : 'inv.chat.see')} <Icon name="arrow-right" size="xs" />
        </button>
      )}
    </div>
  );
}

/* The salon couldn't take the time and asked the owner to choose another: owner → "Choose a time" (a calendar);
   after the pick / booking it says so. The salon sees the same message without the button. */
export function ChatReschedule({ id }) {
  const f = useFmt();
  const d = useDash();
  const { t } = f;
  const pro = !!d.markSeen; // the provider's cabinet (it tracks which direct offers were opened)
  const x = pro ? d.myOffers?.find((o) => o.id === id) : d.marketOffer?.(id);
  if (!x) return null;
  // a direct request (invited) or an answer to my open request (pending): the salon sent me its calendar
  const live = ['invited', 'pending'].includes(x.status);
  const open = live && x.askPick;
  const state = x.status === 'accepted' ? 'done' : !live ? 'closed' : x.pick ? 'picked' : 'open';
  return (
    <div className="chat-inv chat-inv--resched">
      {!pro && open && !x.pick && (
        <button type="button" className="btn btn--primary btn--sm" onClick={() => d.openModal({ pickTime: x.id })}><Icon name="calendar-days" size="sm" /> {t('pt.btn')}</button>
      )}
      {!pro && open && x.pick && (
        <button type="button" className="btn btn--soft btn--xs" onClick={() => d.openModal({ pickTime: x.id })}><Icon name="calendar-days" size="xs" /> {t('pt.change')}</button>
      )}
      {(pro || state !== 'open') && (
        <div className={`chat-inv__st is-${state}`}>
          <span className="chat-inv__ic"><Icon name={state === 'done' ? 'check-check' : state === 'closed' ? 'x-circle' : state === 'picked' ? 'calendar-check' : 'calendar-clock'} size="sm" /></span>
          <span>
            <b>{t('pt.st.' + state)}</b>
            {x.pick?.start && state !== 'closed' && <small>{f.shortDate(String(x.pick.start).slice(0, 10))}, {new Date(x.pick.start).toTimeString().slice(0, 5)}</small>}
            {state === 'open' && x.len && <small>{t('gr.min', { n: x.len })}</small>}
          </span>
        </div>
      )}
    </div>
  );
}
