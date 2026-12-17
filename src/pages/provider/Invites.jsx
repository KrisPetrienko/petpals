/* Direct job offers an owner sent to me (lib/invites.js). The price was calculated from my own rates.
   Accept → optionally give a discount; the final price is held on the owner's card and the job goes into my schedule.
   Decline → pick a reason (+ comment); the owner sees it and can publish the request for everyone.
   Below: requests / bookings owners cancelled lately, with their reason (dismissable).
   The start page shows the new ones on top; the Requests page (views/Requests.jsx) lists all of them by state. */
import { useEffect, useRef, useState } from 'react';
import Icon from '../../components/Icon.jsx';
import Modal from '../../components/Modal.jsx';
import GroomDetails from '../../components/GroomDetails.jsx';
import { DECLINE_REASONS, hoursLeft } from '../../lib/invites.js';
import { checklistOf, offerEur, offerStatusKey } from '../../lib/market.js';
import { curSymbol, eurTo, toEur, ymd } from '../../lib/utils.js';
import { SERVICES } from '../dashboard/data.js';
import { useDash, useFmt } from '../dashboard/shared.jsx';

const PCTS = [0, 5, 10, 15, 20];
const r2 = (n) => Math.round(n * 100) / 100;

export default function Invites() {
  const f = useFmt();
  const d = useDash();
  const { t } = f;
  const [answer, setAnswer] = useState(null); // { x, mode: 'accept' | 'decline' }
  const [folded, setFolded] = useState(true); // offers waiting for the owner: one quiet line until opened
  const all = d.invites || [];
  // the owner's move: I asked them to choose another time and they haven't yet — nothing for me to do meanwhile
  const waiting = all.filter(waitsForOwner);
  const mine = all.filter((x) => !waitsForOwner(x));
  // the big panel folds too; open by default. Folded with these offers — a new one opens it again (it needs an answer)
  const [mainFoldIds, setMainFoldIds] = useState(null);
  const mainFolded = Array.isArray(mainFoldIds) && mine.every((x) => mainFoldIds.includes(x.id));
  const toggleMain = () => setMainFoldIds(mainFolded ? null : mine.map((x) => x.id));
  // opened from a chat message about one of them: show it
  useEffect(() => { if (d.focusInv && waiting.some((x) => x.id === d.focusInv)) setFolded(false); }, [d.focusInv]); // eslint-disable-line react-hooks/exhaustive-deps
  if (!all.length && !d.cancels?.length && !answer) return null;
  const waitRow = waiting.length > 0 && (
    <div className={`pro-invwait${folded ? '' : ' is-open'}`}>
      <button type="button" className="pro-invwait__bar" aria-expanded={!folded} onClick={() => setFolded((v) => !v)}>
        <span className="pro-invwait__ic"><Icon name="hourglass" size="sm" /></span>
        <span className="pro-invwait__txt">
          <b>{t('pro.inv.waitT')} <span className="muted">· {waiting.length}</span></b>
          <small>{waiting.map((x) => `${x.pet} · ${x.owner}`).join(', ')}</small>
        </span>
        <span className="pro-invwait__pets" aria-hidden="true">{waiting.slice(0, 3).map((x) => <img key={x.id} src={x.petImg} alt="" />)}</span>
        <span className="pro-invwait__fold">{t(folded ? 'ocal.show' : 'ocal.hide')} <Icon name={folded ? 'chevron-down' : 'chevron-up'} size="xs" /></span>
      </button>
      {!folded && <div className="pro-invites__list">{waiting.map((x) => <InviteCard key={x.id} x={x} onAnswer={setAnswer} onOpen={d.openInvite} />)}</div>}
    </div>
  );
  return (
    <>
      {d.cancels?.length > 0 && <Cancels />}
      {mine.length > 0 && (
        <section className={`card card--line pro-invites${mainFolded ? ' is-folded' : ''}`} aria-labelledby="proInvTitle">
          <div className="pro-invites__head">
            <h2 id="proInvTitle" className="dash-h2"><span className="tile tile--primary"><Icon name="hand-heart" size="sm" /></span> {t('pro.inv.title')} <span className="dash-badge">{mine.length}</span></h2>
            <button type="button" className="pro-invwait__fold" aria-expanded={!mainFolded} aria-controls="proInvList" onClick={toggleMain}>
              {t(mainFolded ? 'ocal.show' : 'ocal.hide')} <Icon name={mainFolded ? 'chevron-down' : 'chevron-up'} size="xs" />
            </button>
          </div>
          {mainFolded ? (
            <p className="muted pro-invites__lead pro-invites__sum">{mine.map((x) => `${f.svcName(x.svc)} · ${x.pet} · ${x.owner}`).join(', ')}</p>
          ) : (
            <>
              <p className="muted pro-invites__lead">{t('pro.inv.lead')}</p>
              {/* a card opens the request in Requests (the full panel); Accept / Decline on it still answer right here */}
              <div className="pro-invites__list" id="proInvList">
                {mine.map((x) => <InviteCard key={x.id} x={x} onAnswer={setAnswer} onOpen={d.openInvite} />)}
              </div>
              {waitRow}
            </>
          )}
        </section>
      )}
      {/* only offers waiting for owners: no big panel, just the line */}
      {!mine.length && waitRow && <section className="card card--line pro-invites pro-invites--quiet" aria-label={t('pro.inv.title')}>{waitRow}</section>}
      <AnswerModal answer={answer} onClose={() => setAnswer(null)} />
    </>
  );
}

/* A direct offer whose time was taken: I sent free times / asked the owner to choose one, and no choice yet */
export const waitsForOwner = (x) => x.status === 'invited' && !x.pick && !!(x.askPick || x.slots?.length > 0);
/* menu badges / the bell: only offers that need my answer (not those waiting for the owner's choice) */
export const needsMe = (x) => !waitsForOwner(x);

/* One direct job offer in any state: new (accept / decline), accepted, declined, expired, cancelled by the owner */
const STATE_PILL = { accepted: 'pill--accent', declined: 'pill--muted', expired: 'pill--muted', cancelled: 'pill--red' };
/* Direct offers: I answered them ("You declined"). My offers on published requests: the owner answered
   ("They chose you" / "They chose someone else" / "The owner declined" / "Cancelled by the owner"). */
const stateKey = (x, mk) => (x.cancelledBy === 'pro' ? 'pro.offer.cancelledByMe' : x.invite ? 'pro.inv.st.' + x.status : 'pro.offer.' + offerStatusKey(mk, x));
export function InviteCard({ x, onAnswer, onOpen }) {
  const f = useFmt();
  const d = useDash();
  const { t } = f;
  const ref = useRef(null);
  const fresh = x.status === 'invited' && d.seenInv && !d.seenInv.includes(x.id);
  const focus = d.focusInv === x.id;
  // opened from a chat message: scroll to it and light it up once
  useEffect(() => {
    if (!focus) return undefined;
    const tm = setTimeout(() => { ref.current?.scrollIntoView({ behavior: 'smooth', block: 'center' }); d.setFocusInv(null); }, 120);
    return () => clearTimeout(tm);
  }, [focus]); // eslint-disable-line react-hooks/exhaustive-deps
  // on screen for a moment = seen ("new" goes away here and in the chat)
  useEffect(() => {
    if (!fresh || !d.markSeen || !ref.current || typeof IntersectionObserver === 'undefined') return undefined;
    let tm;
    const io = new IntersectionObserver(([e]) => { clearTimeout(tm); if (e.isIntersecting) tm = setTimeout(() => d.markSeen(x.id), 1500); }, { threshold: 0.6 });
    io.observe(ref.current);
    return () => { io.disconnect(); clearTimeout(tm); };
  }, [fresh]); // eslint-disable-line react-hooks/exhaustive-deps
  const cl = checklistOf(d.mk, x.reqId);
  const open = x.status === 'invited';
  // the time it needs is already taken / closed (the salon checks its calendar; other cabinets have no check)
  const busy = open ? d.inviteProblem?.(x) || null : null;
  // the time asked for was taken: I sent my free times (x.slots), the owner picks one (x.pick), I confirm it
  const pick = open && x.pick ? { start: new Date(x.pick.start), end: new Date(x.pick.end) } : null;
  const waitPick = open && !pick && (x.askPick || x.slots?.length > 0);
  const pickWhen = pick ? `${new Intl.DateTimeFormat(f.locale, { weekday: 'short', day: 'numeric', month: 'short' }).format(pick.start)}, ${String(pick.start.getHours()).padStart(2, '0')}:${String(pick.start.getMinutes()).padStart(2, '0')}` : '';
  return (
    <article ref={ref} id={'inv-' + x.id} className={`pro-invite${open ? '' : ' pro-invite--done'}${fresh ? ' is-new' : ''}${focus ? ' is-focus' : ''}${onOpen ? ' is-link' : ''}`}
      {...(onOpen ? {
        role: 'link', tabIndex: 0, 'aria-label': `${t('inv.chat.open')}: ${f.svcName(x.svc)} · ${x.pet}`,
        // a click anywhere on the card opens it, except on its own buttons and links (they keep doing their thing)
        onClick: (e) => { if (!e.target.closest('button, a, input, label, select, textarea')) onOpen(x.id); },
        onKeyDown: (e) => { if (e.target === e.currentTarget && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); onOpen(x.id); } },
      } : {})}>
      {fresh && <span className="pro-invite__new">{t('inv.chat.st.new')}</span>}
      <div className="pro-invite__top">
        <img className="pro-invite__pet" src={x.petImg} alt="" />
        <div style={{ minWidth: 0 }}>
          <b>{f.svcName(x.svc)} · {x.pet}</b>
          <small className="pro-invite__owner"><img src={x.ownerImg} alt="" /> {x.owner}</small>
        </div>
        {open
          ? <span className="pill pill--amber pro-invite__left"><Icon name="hourglass" size="xs" /> {t('pro.inv.left', { h: hoursLeft(x) })}</span>
          : <span className={`pill ${STATE_PILL[x.status] || 'pill--muted'} pro-invite__left`}>{t(stateKey(x, d.mk))}</span>}
      </div>
      <p className="dash-req__meta">
        <span><Icon name={SERVICES[x.svc]?.icon || 'calendar'} size="xs" />{f.dateRange(x.from, x.to)}</span>
        <span><Icon name="clock" size="xs" />{x.time}</span>
        <span><Icon name="map-pin" size="xs" />{t(x.where === 'owner' ? 'pro.inv.atOwner' : 'pro.inv.atMine')}</span>
        {cl && <span><Icon name="clipboard-check" size="xs" />{t('dash.cl.count', { n: cl.items.length })}</span>}
      </p>
      <GroomDetails services={x.services} size={x.size} flags={x.flags} names={x.svcNames} compact />
      {busy && !pick && !waitPick && (
        <div className="pro-invite__busy" role="note"><Icon name="calendar-x" size="xs" /> <span>{busy.msg}</span>
          {d.askOwnerPick && <button type="button" className="btn btn--primary btn--xs" onClick={() => d.askOwnerPick(x)}><Icon name="calendar-clock" size="xs" /> {t('inv.busy.propose')}</button>}
        </div>
      )}
      {waitPick && <p className="pro-invite__wait"><Icon name="hourglass" size="xs" /> <span>{t('inv.busy.wait')}</span></p>}
      {pick && (
        <div className="pro-invite__picked"><Icon name="calendar-check" size="xs" /> <span>{t('inv.busy.picked', { when: pickWhen })}</span>
          <button type="button" className="btn btn--primary btn--xs" onClick={() => d.confirmPick(x)}><Icon name="check" size="xs" /> {t('slot.confirm')}</button>
          {d.askOwnerPick && <button type="button" className="link-btn" onClick={() => d.askOwnerPick(x)}>{t('inv.busy.again')}</button>}
        </div>
      )}
      {x.notes && <p className="dash-req__note"><q>{x.notes}</q></p>}
      {x.status === 'declined' && x.declineReason && (
        <p className="pro-req__note pro-req__note--cancel"><b>{t('pro.refuse.yourReason')}:</b> {t('pro.inv.r.' + x.declineReason)}{x.declineNote ? <> — <q>{x.declineNote}</q></> : null}</p>
      )}
      {x.status === 'cancelled' && (
        <p className="pro-req__note pro-req__note--cancel"><b>{t('pro.cancel.reason')}:</b> {x.cancelReason ? t((x.cancelledBy === 'pro' ? 'pro.bc.r.' : 'dash.cr.') + x.cancelReason) : t('pro.cancel.noReason')}{x.cancelNote ? <> — <q>{x.cancelNote}</q></> : null}</p>
      )}
      <div className="pro-invite__foot">
        <span className="pro-invite__price">
          <b>{f.money2(offerEur(x))}</b>
          {x.invite && <small>{x.discount ? t('pro.inv.withDiscount', { off: f.money2(x.discount) }) : t('pro.inv.byRates')}</small>}
        </span>
        <button type="button" className="link-btn" style={{ fontSize: '.8rem' }} onClick={() => { d.go('messages'); d.openConv('m-' + x.id); }}>
          <Icon name="message-circle" size="xs" /> {t('pro.inv.chat')}
        </button>
        {onOpen && <button type="button" className="icon-btn icon-btn--plain icon-btn--sm pro-invite__open" onClick={() => onOpen(x.id)} title={t('inv.chat.open')} aria-label={t('inv.chat.open')}><Icon name="arrow-up-right" size="sm" /></button>}
        {/* accepted but I can't make it after all: cancel before it starts (the owner is told, the request goes back to the others) */}
        {x.status === 'accepted' && d.openCancelBooking && (x.from || '') >= ymd(new Date()) && (
          <button type="button" className="btn btn--ghost-danger btn--xs" onClick={() => d.openCancelBooking(x.id)}><Icon name="calendar-x" size="xs" /> {t('pro.bc.actReq')}</button>
        )}
        {open && onAnswer && !pick && !waitPick && (
          <>
            <button type="button" className="btn btn--line btn--xs" onClick={() => onAnswer({ x, mode: 'decline' })}>{t('pro.inv.decline')}</button>
            <button type="button" className="btn btn--primary btn--xs" disabled={!!busy} title={busy?.msg} onClick={() => onAnswer({ x, mode: 'accept' })}><Icon name="check" size="xs" /> {t('pro.inv.accept')}</button>
          </>
        )}
      </div>
    </article>
  );
}

/* Accept (with an optional discount) or decline (with a reason) one direct job offer */
export function AnswerModal({ answer, onClose }) {
  const f = useFmt();
  const d = useDash();
  const { t } = f;
  const [shown, setShown] = useState(null); // keeps the content while the dialog animates closed
  const [off, setOff] = useState(''); // discount as typed, in the bar currency
  const [reason, setReason] = useState(null);
  const [note, setNote] = useState('');
  const [err, setErr] = useState('');

  useEffect(() => {
    if (!answer) return;
    setShown(answer);
    setOff(''); setReason(null); setNote(''); setErr('');
  }, [answer]);

  const a = answer || shown;
  if (!a) return null;
  const { x } = a;
  const busy = d.inviteProblem?.(x) || null;
  const mode = a.mode === 'accept' && busy ? 'decline' : a.mode; // a taken time can only be declined
  const price = offerEur(x);
  const offEur = off === '' ? 0 : r2(toEur(Number(off) || 0, f.currency));
  const total = r2(price - offEur);
  const maxOff = r2(price - 1); // at least 1 € stays for the job
  const pctOf = (p) => (p ? String(eurTo(r2(price * p / 100), f.currency)) : '');

  function onSubmit(e) {
    e.preventDefault();
    if (mode === 'accept') {
      if (offEur < 0 || offEur > maxOff) { setErr(t('pro.inv.discountErr', { max: f.money2(maxOff) })); return; }
      if (d.acceptInvite(x, { discount: offEur, note: note.trim() })) onClose();
    } else {
      const why = reason || (busy ? 'busy' : null);
      if (!why) { setErr(t('pro.inv.reasonErr')); return; }
      if (why === 'other' && !note.trim()) { setErr(t('pro.inv.noteErr')); return; }
      if (d.declineInvite(x, { reason: why, note: note.trim() })) onClose();
    }
  }

  return (
    <Modal open={!!answer} onClose={onClose} labelledBy="invAnsTitle" panelAs="form" panelClass="dash-modal__panel--sm" panelProps={{ noValidate: true, onSubmit }}>
      <div className="dash-modal__head">
        <h2 id="invAnsTitle">{t(mode === 'accept' ? 'pro.inv.acceptTitle' : 'pro.inv.declineTitle')}</h2>
        <button type="button" className="icon-btn icon-btn--plain" data-close aria-label={t('dash.close')}><Icon name="x" /></button>
      </div>
      <div className="dash-modal__body">
        <div className="dash-summary">
          <img src={x.petImg} alt="" />
          <div><b>{f.svcName(x.svc)} · {x.pet}</b><small>{f.dateRange(x.from, x.to)} · {x.time} · {x.owner}</small></div>
        </div>

        {busy && (
          <div className="dash-policy dash-policy--warn" role="alert"><Icon name="calendar-x" size="sm" /><span><b>{t('pro.inv.x.title')}</b> {busy.msg} {t('pro.inv.x.hint')}</span></div>
        )}
        {mode === 'accept' ? (
          <>
            <div>
              <p className="dash-label">{t('pro.inv.discount')} <small>({t('pro.inv.optional')})</small></p>
              <div className="dash-chips">
                {PCTS.map((p) => (
                  <button key={p} type="button" className="chip chip--sm" aria-pressed={off === pctOf(p)} onClick={() => { setOff(pctOf(p)); setErr(''); }}>
                    {p ? `−${p} %` : t('pro.inv.noDiscount')}
                  </button>
                ))}
              </div>
              <div className="field" style={{ marginTop: '.6rem' }}><Icon name="wallet" /><div className="field__body">
                <label htmlFor="invOff">{t('pro.inv.discountAmount')}, {curSymbol(f.currency)}</label>
                <input id="invOff" type="number" min="0" step="any" inputMode="decimal" placeholder="0" value={off} onChange={(e) => { setOff(e.target.value); setErr(''); }} />
              </div></div>
            </div>
            <div className="pro-inv-sum">
              <div><span>{t('pro.inv.byRates')}</span><span>{f.money2(price)}</span></div>
              {offEur > 0 && <div className="pro-inv-sum__off"><span>{t('pro.inv.discount')}</span><span>−{f.money2(offEur)}</span></div>}
              <div className="pro-inv-sum__total"><span>{t('pro.inv.youGet')}</span><b>{f.money2(Math.max(total, 0))}</b></div>
            </div>
          </>
        ) : (
          <div>
            <p className="dash-label">{t('pro.inv.reason')}</p>
            <div className="dash-chips">
              {DECLINE_REASONS.map((k) => (
                <button key={k} type="button" className="chip chip--sm" aria-pressed={(reason || (busy ? 'busy' : null)) === k} onClick={() => { setReason(k); setErr(''); }}>{t('pro.inv.r.' + k)}</button>
              ))}
            </div>
          </div>
        )}

        <div className="field field--top"><Icon name="message-square-text" /><div className="field__body">
          <label htmlFor="invAnsNote">{t(mode === 'accept' ? 'pro.inv.noteAccept' : reason === 'other' ? 'pro.inv.noteRequired' : 'pro.inv.noteDecline')}</label>
          <textarea id="invAnsNote" rows="2" value={note} onChange={(e) => { setNote(e.target.value); setErr(''); }}
            placeholder={t(mode === 'accept' ? 'pro.inv.noteAcceptPh' : 'pro.inv.noteDeclinePh')} />
        </div></div>

        {err && <p className="field-err" role="alert">{err}</p>}
        {mode === 'accept' && <p className="muted" style={{ fontSize: '.8rem' }}><Icon name="shield-check" size="xs" /> {t('pro.inv.holdNote')}</p>}
      </div>
      <div className="dash-modal__foot">
        <button type="button" className="btn btn--line btn--sm" data-close>{t('dash.cancel')}</button>
        {mode === 'accept'
          ? <button type="submit" className="btn btn--primary btn--sm"><Icon name="check" size="sm" /> {t('pro.inv.acceptBtn', { total: f.money2(Math.max(total, 0)) })}</button>
          : <button type="submit" className="btn btn--danger btn--sm">{t('pro.inv.declineBtn')}</button>}
      </div>
    </Modal>
  );
}

/* Owners cancelled these requests / bookings: why, and their comment */
export function Cancels() {
  const f = useFmt();
  const d = useDash();
  const { t } = f;
  return (
    <section className="card card--line pro-cancels" aria-labelledby="proCancelTitle">
      <h2 id="proCancelTitle" className="dash-h2"><span className="tile tile--muted"><Icon name="calendar-x" size="sm" /></span> {t('pro.cancel.title')} <span className="dash-badge dash-badge--muted">{d.cancels.length}</span></h2>
      <div className="pro-invites__list">
        {d.cancels.map((x) => (
          <article key={x.id} className="pro-invite pro-invite--cancelled">
            <div className="pro-invite__top">
              <img className="pro-invite__pet" src={x.petImg} alt="" />
              <div style={{ minWidth: 0 }}>
                <b>{f.svcName(x.svc)} · {x.pet}</b>
                <small className="pro-invite__owner"><img src={x.ownerImg} alt="" /> {x.owner}</small>
              </div>
              <span className="pill pill--red pro-invite__left">{t(x.cancelledFrom === 'accepted' ? 'pro.cancel.booking' : 'pro.cancel.request')}</span>
            </div>
            <p className="dash-req__meta">
              <span><Icon name={SERVICES[x.svc]?.icon || 'calendar'} size="xs" />{f.dateRange(x.from, x.to)}</span>
              <span><Icon name="clock" size="xs" />{x.time}</span>
            </p>
            <p className="pro-cancel__why"><b>{t('pro.cancel.reason')}:</b> {x.cancelReason ? t('dash.cr.' + x.cancelReason) : t('pro.cancel.noReason')}</p>
            {x.cancelNote && <p className="dash-req__note"><q>{x.cancelNote}</q></p>}
            <div className="pro-invite__foot">
              <span className="muted" style={{ fontSize: '.75rem', marginRight: 'auto' }}>{new Intl.DateTimeFormat(f.locale, { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }).format(x.cancelledAt)}</span>
              <button type="button" className="link-btn" style={{ fontSize: '.8rem' }} onClick={() => { d.go('messages'); d.openConv('m-' + x.id); }}>
                <Icon name="message-circle" size="xs" /> {t('pro.inv.chat')}
              </button>
              <button type="button" className="btn btn--line btn--xs" onClick={() => d.dismissCancel(x.id)}><Icon name="check" size="xs" /> {t('pro.cancel.ok')}</button>
            </div>
          </article>
        ))}
      </div>
    </section>
  );
}
