/* Messages: one conversation per person. All chats with the same person (each request / offer / job offer has its own
   thread in the marketplace, plus a general one) are shown as one timeline; a divider marks where the topic changes. */
import ChatSlots from '../../../components/ChatSlots.jsx';
import ChatInvite, { ChatReschedule } from '../../../components/ChatInvite.jsx';
import ChatOffer from '../../../components/ChatOffer.jsx';
import ChatDossier, { openOrders } from '../ChatDossier.jsx';
import { useMarket } from '../../../lib/market.js';
import { Fragment, useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import Icon from '../../../components/Icon.jsx';
import { ls, readImages } from '../../../lib/utils.js';
import { useDash, useFmt } from '../shared.jsx';
import { proOfConv } from '../modals/ProviderProfileModal.jsx';
import { isAccepting } from '../../../lib/pros.js';

const nowTime = () => new Date().toTimeString().slice(0, 5);
const DOS_KEY = 'petpals:chat-dossier';
const WIDE = '(min-width: 1280px)'; // room for the dossier next to the chat
/* Archive, not delete: a chat only leaves the list, its history stays (and so stays available if there is a dispute).
   Per account: { [person key]: key of the last message when it was archived }. A newer message brings the chat back. */
const archKey = (who) => `petpals:u:${who}:chatArchive`;

export default function Messages() {
  const f = useFmt();
  const d = useDash();
  const { t } = f;
  const [filter, setFilter] = useState('');
  const [text, setText] = useState('');
  const [pendingImg, setPendingImg] = useState(null);
  const threadRef = useRef(null);
  const inputRef = useRef(null);
  const fileRef = useRef(null);
  // the dossier: a column on wide screens (hidden / shown, remembered), else a panel opened from the chat header
  const [dosOn, setDosOn] = useState(() => { try { return localStorage.getItem(DOS_KEY) !== '0'; } catch { return true; } });
  const [wide, setWide] = useState(() => window.matchMedia(WIDE).matches);
  const [sheet, setSheet] = useState(false);
  useEffect(() => { const mq = window.matchMedia(WIDE); const on = () => setWide(mq.matches); mq.addEventListener('change', on); return () => mq.removeEventListener('change', on); }, []);
  useEffect(() => { if (!sheet) return undefined; const k = (e) => { if (e.key === 'Escape') setSheet(false); }; document.addEventListener('keydown', k); return () => document.removeEventListener('keydown', k); }, [sheet]);
  const mk = useMarket();
  const viewer = d.uid ?? d.me?.id ?? 'guest';
  const [arch, setArch] = useState(() => ls.get(archKey(viewer), {}) || {});
  const [showArch, setShowArch] = useState(false);
  const saveArch = (next) => { setArch(next); ls.set(archKey(viewer), next); };
  const toggleDos = () => { if (!wide) { setSheet(true); return; } setDosOn((v) => { try { localStorage.setItem(DOS_KEY, v ? '0' : '1'); } catch { /* private mode */ } return !v; }); };

  // Optional per-dashboard tweaks: { actions(conv), onPerson(conv), emptyKey } (the provider panels use them)
  const cfg = d.msgConfig || {};
  const pro = !!d.msgConfig; // provider cabinets configure the chat; the owner's dashboard does not
  // What a chat is about: its request / offer (topic), else the owner's request it points at, else a general question
  const topicOf = (conv) => {
    if (conv.topic) return conv.topic;
    const r = conv.reqId != null && d.requests.find((x) => x.id === conv.reqId);
    return r ? { svc: r.svc, pet: r.pet, from: r.from, to: r.to } : null;
  };
  const topicLabel = (conv) => { const tp = topicOf(conv); return tp ? `${f.svcName(tp.svc)} · ${tp.pet} · ${f.dateRange(tp.from, tp.to)}` : t('dash.msg.general'); };
  const msgKey = (m) => `${m[2] || ''}T${m[3] || ''}`; // day + time → chronological order

  // People: every chat with the same person in one group, newest conversation first
  const groups = useMemo(() => {
    const map = new Map();
    d.convs.forEach((x) => {
      const key = x.person || x.id;
      if (!map.has(key)) map.set(key, { key, convs: [] });
      map.get(key).convs.push(x);
    });
    return [...map.values()].map((g) => {
      const msgs = g.convs.flatMap((x) => x.msgs.map((m, i) => ({ m, conv: x, k: msgKey(m), ts: m[5] || 0, i })))
        .sort((a, b) => (a.k < b.k ? -1 : a.k > b.k ? 1 : 0) || (a.ts && b.ts ? a.ts - b.ts : 0));
      const last = msgs[msgs.length - 1];
      const head = last?.conv || g.convs[0]; // name / photo / rating of the latest chat
      return { ...g, msgs, last, head, unread: g.convs.reduce((n, x) => n + (x.unread || 0), 0), topics: new Set(g.convs.map((x) => topicLabel(x))).size };
    }).sort((a, b) => ((b.last?.k || '') > (a.last?.k || '') ? 1 : (b.last?.k || '') < (a.last?.k || '') ? -1 : 0));
  }, [d.convs, d.requests, f]); // eslint-disable-line react-hooks/exhaustive-deps
  // a chat with an unfinished order never stays in the archive (and can't be put there)
  const busy = (x) => openOrders(mk, x.convs)[0] || null;
  const isArch = (x) => arch[x.key] != null && (x.last?.k || '') <= arch[x.key] && !busy(x);
  const live = groups.filter((x) => !isArch(x));
  const archived = groups.filter(isArch);
  const listed = showArch ? archived : live;
  const g = groups.find((x) => x.convs.some((y) => y.id === d.currentConv)) || live[0] || groups[0];
  const gArch = !!g && isArch(g);
  // open the other person's profile: a cabinet's own (cfg.onPerson) or, for owners, the provider's (offering a job lives there)
  const openPerson = cfg.onPerson ? () => cfg.onPerson(c) : !cfg.actions ? () => d.openProfile({ convId: c.id }) : null;
  const openGroup = (x) => d.openConv((x.last?.conv || x.convs[0]).id);
  const gBusy = g ? busy(g) : null;
  function archive() {
    if (gBusy) { d.toast?.(t('dash.msg.archiveLocked', { when: f.dateRange(gBusy.from, gBusy.to) })); return; }
    saveArch({ ...arch, [g.key]: g.last?.k || '' });
    d.toast?.(t('dash.msg.archived'));
    const next = live.find((x) => x.key !== g.key);
    if (next && !showArch) openGroup(next); else d.setThreadOpen?.(false);
  }
  function unarchive() {
    const { [g.key]: _, ...rest } = arch; // eslint-disable-line no-unused-vars
    saveArch(rest);
    d.toast?.(t('dash.msg.unarchived'));
    if (showArch && archived.length <= 1) setShowArch(false);
  }
  // the chat the next message goes to: the one the person last wrote in
  const c = g && (g.convs.find((x) => x.id === d.currentConv && x.msgs.length) || g.last?.conv || g.convs[0]);
  // owners: offer this provider a job straight from the chat (the same direct offer as on their profile)
  const chatPro = !cfg.actions && !cfg.onPerson && d.openInvite && !d.markSeen ? proOfConv(c) : null; // markSeen = a provider cabinet (its openInvite opens Requests)
  const canOffer = !!chatPro?.svcs?.length && isAccepting(chatPro.id);

  // everything in the open conversation counts as read (every topic)
  useEffect(() => {
    g?.convs.forEach((x) => { if (x.unread > 0) d.readConv?.(x.id); });
  }, [g?.key, g?.msgs.length]); // eslint-disable-line react-hooks/exhaustive-deps

  // Keep the thread scrolled to the newest message
  useEffect(() => {
    if (threadRef.current) threadRef.current.scrollTop = threadRef.current.scrollHeight;
  }, [g?.key, g?.msgs.length]);

  // Auto-grow the textarea
  useEffect(() => {
    const el = inputRef.current;
    if (!el) return;
    el.style.height = 'auto';
    el.style.height = el.scrollHeight + 'px';
  }, [text]);

  function onSend(e) {
    e.preventDefault();
    const body = text.trim();
    if (!c || (!body && !pendingImg)) return;
    const convId = c.id;
    d.sendMessage(convId, ['me', body, f.TODAY, nowTime(), pendingImg]);
    setText('');
    setPendingImg(null);
    if (fileRef.current) fileRef.current.value = '';
  }

  // No chats yet: they start from a request (offers), a direct job offer or "Message" on a provider's profile
  if (!g || !c) {
    return (
      <section className="dash-view">
        <h1 className="dash-h1">{t('dash.nav.messages')}</h1>
        <div className="card card--line pro-empty" style={{ padding: '2.5rem 1.5rem', textAlign: 'center' }}>
          <span className="tile tile--accent" style={{ margin: '0 auto .75rem' }}><Icon name="messages-square" /></span>
          <b style={{ display: 'block', marginBottom: '.25rem' }}>{t('dash.msg.emptyT')}</b>
          <p className="muted" style={{ fontSize: '.875rem' }}>{t(cfg.emptyKey || 'dash.msg.emptyD')}</p>
        </div>
      </section>
    );
  }

  let lastDay = null;
  let lastTopic = null;
  let lastWho = null;
  return (
    <section className="dash-view">
      <div className={`card card--line dash-chat${d.threadOpen ? ' is-thread' : ''}${wide && dosOn ? ' has-dos' : ''}`}>
        <div className="dash-chat__list">
          <div className="dash-chat__list-head">
            <div className="dash-chat__title">
              {showArch && <button type="button" className="icon-btn icon-btn--plain" aria-label={t('dash.msg.back')} onClick={() => setShowArch(false)}><Icon name="arrow-left" size="sm" /></button>}
              <h1>{t(showArch ? 'dash.msg.archive' : 'dash.nav.messages')}</h1>
              {!showArch && archived.length > 0 && (
                <button type="button" className="btn btn--line btn--xs dash-chat__arch-link" onClick={() => setShowArch(true)}>
                  <Icon name="archive" size="xs" /> {t('dash.msg.archive')} · {archived.length}
                </button>
              )}
            </div>
            <div className="field field--pill"><Icon name="search" size="sm" /><div className="field__body">
              <input type="search" placeholder={t('dash.msg.search')} aria-label={t('dash.msg.search')} value={filter} onChange={(e) => setFilter(e.target.value)} />
            </div></div>
          </div>
          <div className="dash-chat__convs">
            {showArch && <p className="dash-chat__arch-note"><Icon name="lock" size="xs" /> {t('dash.msg.archiveNote')}</p>}
            {!listed.length && <p className="dash-chat__arch-note">{t(showArch ? 'dash.msg.archiveEmpty' : 'dash.msg.allArchived')}</p>}
            {listed.filter((x) => x.head.name.toLowerCase().includes(filter.trim().toLowerCase())).map((x) => {
              // a chat just opened from a profile has no messages yet
              const [who, body, day, time, img] = x.last?.m || [];
              const when = !day ? '' : day === f.TODAY ? time : f.relDay(day);
              const preview = img && !body ? t('dash.msg.photo') : body;
              return (
                <button key={x.key} type="button" className="dash-conv" aria-current={x.key === g.key} onClick={() => openGroup(x)}>
                  <span className={`dash-ava${x.head.online ? ' is-online' : ''}`}><img src={x.head.img} alt="" /></span>
                  <span className="dash-conv__body">
                    <span className="dash-conv__row"><b>{x.head.name}</b><small>{when}</small></span>
                    <span className="dash-conv__row">
                      <span className="dash-conv__last">{who === 'me' ? t('dash.msg.you') + ' ' : ''}{preview}</span>
                      {x.unread > 0 && <span className="dash-badge">{x.unread}</span>}
                    </span>
                    <span className="dash-conv__ctx" style={{ display: 'block' }}>{x.topics > 1 ? t('dash.msg.topicsN', { n: x.topics }) : topicLabel(x.last?.conv || x.convs[0])}</span>
                  </span>
                </button>
              );
            })}
          </div>
        </div>

        <div className="dash-chat__thread">
          <div className="dash-chat__head">
            <button type="button" className="icon-btn icon-btn--plain dash-chat__back" aria-label={t('dash.msg.back')} onClick={() => d.setThreadOpen(false)}><Icon name="arrow-left" /></button>
            {/* the person's profile: the owner opens the provider's, a sitter its client's (cfg.onPerson);
                photo + name are the link (with «Профиль ›» under the name), and the same as an icon on the right */}
            {openPerson ? (
              <button type="button" className="dash-chat__who dash-chat__who--link" onClick={openPerson} aria-label={t('dash.msg.profile') + ': ' + g.head.name}>
                <span className="dash-ava is-online"><img src={g.head.img} alt="" /></span>
                <span className="dash-chat__head-info"><b>{g.head.name}</b><small>{[c.rating !== undefined && '★ ' + f.rating(c.rating), c.rating !== undefined && c.price?.amount && f.priceLabel(c.price)].filter(Boolean).join(' · ')}{' '}
                  <span className="dash-chat__go">{t('dash.msg.profile')} <Icon name="chevron-right" size="xs" /></span></small></span>
              </button>
            ) : (
              <>
                <div className="dash-ava is-online"><img src={g.head.img} alt="" /></div>
                <div className="dash-chat__head-info"><b>{g.head.name}</b><small>{[c.rating !== undefined && '★ ' + f.rating(c.rating), c.rating !== undefined && c.price?.amount && f.priceLabel(c.price)].filter(Boolean).join(' · ')}</small></div>
              </>
            )}
            {cfg.actions?.(c)}
            {/* quiet tools on the far right: the person's profile, archive this chat, show / hide the details panel */}
            <span className="dash-chat__tools">
              {chatPro && (
                <button type="button" className="dash-chat__tool" onClick={() => d.openInvite(chatPro.slug, c.id)} disabled={!canOffer}
                  title={canOffer ? t('dash.inv.offer') : t('dash.inv.paused', { name: chatPro.name })} aria-label={t('dash.inv.offer') + ': ' + g.head.name}>
                  <Icon name="hand-heart" size="sm" />
                </button>
              )}
              {openPerson && (
                <button type="button" className="dash-chat__tool dash-chat__tool--person" onClick={openPerson} title={t('dash.msg.profile')} aria-label={t('dash.msg.profile') + ': ' + g.head.name}>
                  <Icon name="user-round" size="sm" />
                </button>
              )}
              <button type="button" className={`dash-chat__tool dash-chat__arch-btn${gBusy ? ' is-locked' : ''}`} onClick={gArch ? unarchive : archive} aria-disabled={gBusy ? 'true' : undefined}
                title={gBusy ? t('dash.msg.archiveLocked', { when: f.dateRange(gBusy.from, gBusy.to) }) : t(gArch ? 'dash.msg.unarchive' : 'dash.msg.toArchive')}
                aria-label={t(gArch ? 'dash.msg.unarchive' : 'dash.msg.toArchive')}>
                <Icon name={gArch ? 'archive-restore' : 'archive'} size="sm" />
              </button>
              <button type="button" className={`dash-chat__tool dash-chat__dos-btn${wide && dosOn ? ' is-on' : ''}`} aria-pressed={wide ? dosOn : undefined} onClick={toggleDos}
                title={t(wide && dosOn ? 'dash.dos.hide' : 'dash.dos.show')} aria-label={t(wide && dosOn ? 'dash.dos.hide' : 'dash.dos.show')}>
                <Icon name={wide && dosOn ? 'panel-right-close' : 'panel-right-open'} size="sm" />
              </button>
            </span>
          </div>
          {gArch && (
            <p className="dash-chat__arch-bar"><Icon name="archive" size="xs" /> <span>{t('dash.msg.inArchive')}</span>
              <button type="button" className="btn btn--line btn--xs" onClick={unarchive}><Icon name="archive-restore" size="xs" /> {t('dash.msg.unarchive')}</button>
            </p>
          )}
          <div className="dash-thread" ref={threadRef} aria-live="polite">
            {g.msgs.map(({ m, conv, i }, n) => {
              const [who, body, day, time, img, , extra] = m;
              const sep = day !== lastDay ? <p className="dash-thread__day"><span>{day === f.TODAY ? t('dash.today') : f.relDay(day)}</span></p> : null;
              lastDay = day;
              const topicHere = topicLabel(conv);
              const topicSep = g.topics > 1 && topicHere !== lastTopic ? <p className="dash-thread__topic"><Icon name="clipboard-list" size="xs" /> {topicHere}</p> : null;
              // the same person again, same day and topic: one block of bubbles, close together
              const cont = !sep && !topicSep && lastWho === who;
              lastTopic = topicHere; lastWho = who;
              return (
                <Fragment key={conv.id + ':' + i + ':' + n}>
                  {sep}
                  {topicSep}
                  <div className={`dash-bubble dash-bubble--${who}${cont ? ' is-cont' : ''}`}>
                    {img && <img src={img} alt="" />}{body}
                    {i === 0 && <ChatOffer conv={conv} />}{/* a salon's offer: the card opens its chat */}
                    {extra?.invite && <ChatInvite id={extra.invite} />}
                    {extra?.reschedule && <ChatReschedule id={extra.reschedule} />}
                    {extra && (extra.slots || extra.pick) && <ChatSlots extra={extra} conv={conv} />}
                    <div className="dash-bubble__meta">{time}{who === 'me' && <Icon name="check-check" size="xs" />}</div>
                  </div>
                </Fragment>
              );
            })}
          </div>
          {pendingImg && (
            <div className="dash-attach">
              <div className="dash-thumb dash-thumb--sm"><img src={pendingImg} alt="" />
                <button type="button" aria-label={t('dash.remove')} onClick={() => { setPendingImg(null); if (fileRef.current) fileRef.current.value = ''; }}><Icon name="x" size="xs" /></button>
              </div>
            </div>
          )}
          {c.demoClient ? (
            // a client from the demo history without an account: nobody would receive the message
            <p className="dash-demo-client"><Icon name="alert-circle" size="sm" /> {t('pro.msg.demoClient')}</p>
          ) : (
          <form className="dash-compose" onSubmit={onSend}>
            <label className="icon-btn icon-btn--plain dash-attach-btn" title={t('dash.msg.attach')} aria-label={t('dash.msg.attach')}>
              <Icon name="paperclip" />
              <input ref={fileRef} type="file" accept="image/*" hidden onChange={(e) => readImages(e.target.files, 1).then(([url]) => { if (url) setPendingImg(url); })} />
            </label>
            <div className="field"><div className="field__body">
              <textarea ref={inputRef} rows="1" placeholder={t('dash.msg.placeholder')} aria-label={t('dash.msg.placeholder')} value={text}
                onChange={(e) => setText(e.target.value)}
                onKeyDown={(e) => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); e.currentTarget.form.requestSubmit(); } }} />
            </div></div>
            <button type="submit" className="dash-send" aria-label={t('dash.msg.send')}><Icon name="send-horizontal" /></button>
          </form>
          )}
        </div>
        {wide && dosOn && <aside className="dash-chat__dos" aria-label={t('dash.dos.title')}><ChatDossier g={g} pro={pro} /></aside>}
      </div>
      {sheet && !wide && createPortal(
        <>
          <div className="rqa-shade" onClick={() => setSheet(false)} />
          <aside className="dash-dos-sheet" role="dialog" aria-modal="true" aria-label={t('dash.dos.title')} onClickCapture={(e) => { if (e.target.closest('.dos__acts button')) setSheet(false); }}>
            <button type="button" className="dash-dos-sheet__x" aria-label={t('dash.close')} onClick={() => setSheet(false)}><Icon name="x" size="sm" /></button>
            <ChatDossier g={g} pro={pro} />
          </aside>
        </>, document.body,
      )}
    </section>
  );
}
