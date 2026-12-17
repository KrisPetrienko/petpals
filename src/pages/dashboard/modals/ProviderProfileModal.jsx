/* Profile of a provider: who they are, rating, price, the owner's history with them; favourite ❤, message,
   offer a job directly. Opened from a chat, the search, "My providers" or a personal link (/s/<slug>).
   target: { slug?, convId? } — a directory provider (lib/pros.js) and/or the chat it was opened from. */
import { useRef } from 'react';
import Icon from '../../../components/Icon.jsx';
import Modal from '../../../components/Modal.jsx';
import { isAccepting, proBySlug, proByName, proOfIdentity } from '../../../lib/pros.js';
import { distKm, profileGeo } from '../../../lib/geo.js';
import { sitterOf, StatusPill, useDash, useFmt } from '../shared.jsx';
import { SERVICES } from '../data.js';
import { VET_PLANS, VET_SKILLS, clinicOf, insuredPet, itemName, planName, readVet } from '../../../lib/vet.js';
import { freeAlternatives, slotLen } from '../../groomer/availability.js';
import { ymd } from '../../../lib/utils.js';

/** Directory provider behind a chat (live chats carry the marketplace identity of the offer) */
export const proOfConv = (c) => (c ? proOfIdentity(c.pro) || proByName(c.name) : null);
/** Directory provider of a request (accepted offer, demo sitter or a direct offer) */
export const proOfRequest = (r) => proOfIdentity(r.pro) || proOfIdentity(r.invitePro) || proByName(sitterOf(r)?.name);

export default function ProviderProfileModal({ target }) {
  const f = useFmt();
  const d = useDash();
  const { t } = f;
  // Keep the last profile visible while the dialog animates closed
  const last = useRef(null);
  if (target) {
    const conv = target.convId != null ? d.convs.find((c) => c.id === target.convId) : null;
    const pro = target.slug ? proBySlug(target.slug) : proOfConv(conv);
    if (pro || conv) last.current = { pro, conv };
  }
  if (!last.current) return null;
  const { pro: p, conv: c } = last.current;

  // what we show: the directory profile, else what the chat knows
  const name = p?.name || c.name;
  const img = p?.img || c.img;
  const rating = p ? p.rating : c?.rating ?? null; // null = no reviews yet
  const price = c?.price || p?.price;
  // how far they are from my address (My profile), when both are on the map
  const myGeo = profileGeo(d.profile);
  const dist = p?.geo && myGeo ? distKm(myGeo, p.geo) : null;
  const fav = p && d.favs.includes(p.slug);
  const history = d.requests
    .filter((r) => !['invited', 'inviteDeclined'].includes(r.status) && (p ? proOfRequest(r)?.slug === p.slug : sitterOf(r)?.name === name))
    .sort((a, b) => (a.from < b.from ? 1 : -1));
  const done = history.filter((r) => r.status === 'completed').length;
  const myReviews = p && d.myReviewsOf ? d.myReviewsOf(p.id).sort((a, b) => (b.ts || 0) - (a.ts || 0)) : [];
  const current = c && d.requests.find((r) => r.id === c.reqId);
  const paused = !!p && !isAccepting(p.id); // the provider switched off "Accepting orders"
  const canInvite = !!p?.svcs.length && !paused;
  // a vet clinic: no price list — the owner describes the problem; its plans and partner insurance (lib/vet.js)
  const vet = p?.offers?.vetVisit ? clinicOf(p.id) : null;
  const vetStore = vet ? readVet() : null;
  const onPlan = (planId) => vetStore?.contracts.filter((k) => k.ownerId === d.uid && k.clinicId === p.id && k.status === 'active' && k.planId === planId) || [];

  function write() {
    if (c) { d.closeModal(); d.go('messages'); d.openConv(c.id); return; }
    d.closeModal();
    d.messagePro(p);
  }

  return (
    <Modal open={!!target} onClose={d.closeModal} labelledBy="proTitle" panelClass="dash-modal__panel--pro">
      <div className="dash-modal__head">
        <h2 id="proTitle">{t('dash.pro.title')}</h2>
        <div style={{ display: 'flex', gap: '.25rem' }}>
          {p && (
            <button type="button" className={`icon-btn icon-btn--plain dash-fav${fav ? ' is-fav' : ''}`} aria-pressed={fav}
              aria-label={t(fav ? 'dash.fav.remove' : 'dash.fav.add')} title={t(fav ? 'dash.fav.remove' : 'dash.fav.add')} onClick={() => d.toggleFav(p)}>
              <Icon name="heart" />
            </button>
          )}
          <button type="button" className="icon-btn icon-btn--plain" data-close aria-label={t('dash.close')}><Icon name="x" /></button>
        </div>
      </div>
      <div className="dash-modal__body dash-pro__body">
        <div className="dash-pro__col">
          <div className="dash-pro">
            <span className={`dash-ava dash-pro__ava${c?.online ?? true ? ' is-online' : ''}`}><img src={img} alt="" /></span>
            <div style={{ minWidth: 0 }}>
              <h3 className="dash-pro__name">{name} {p?.verified && <Icon name="badge-check" size="sm" className="dash-pro__check" />}</h3>
              {p && <p className="muted">{t('prole.' + p.roleKey)}{p.pets ? ' · ' + p.pets.map((k) => t('pet.' + k)).join(', ') : ''}</p>}
              <p className="dash-pro__meta">
                <span><Icon name="star" size="xs" className="dash-pro__star" /> <b>{f.rating(rating)}</b>{p?.reviews ? ' · ' + t('dash.pro.reviews', { n: p.reviews }) : ''}</span>
              </p>
            </div>
          </div>

          {vet ? (
            <div className="vt-pro">
              {vet.profile.cover && <img className="vt-pro__cover" src={vet.profile.cover} alt="" />}
              {vet.profile.about && <p>{vet.profile.about}</p>}
              <div className="vt-row">
                {vet.profile.species.map((s) => <span key={s} className="pill pill--muted">{t('anq.pets.' + s)}{s === 'other' && vet.profile.otherSpecies?.trim() ? ` (${vet.profile.otherSpecies.trim()})` : ''}</span>)}
                {vet.profile.consult && <span className="pill pill--accent"><Icon name="message-circle" size="xs" /> {t('vet.o.consult')}</span>}
                {vet.profile.urgent && <span className="pill pill--red"><Icon name="siren" size="xs" /> {t('vet.o.urgentOk')}</span>}
              </div>
              {/* what the clinic has (Clinic profile → «Что умеем»), how to get there and pay, the languages */}
              {((vet.profile.skills || []).length > 0 || (vet.profile.amenities || []).length > 0 || vet.profile.langs) && (
                <div className="vt-row" style={{ flexWrap: 'wrap' }}>
                  {(vet.profile.skills || []).map((k) => <span key={k} className="pill pill--accent">{VET_SKILLS.includes(k) ? t('vet.cp2.sk.' + k) : k}</span>)}
                  {(vet.profile.amenities || []).map((k) => <span key={k} className="pill pill--muted">{t('vet.cp2.am.' + k)}</span>)}
                  {vet.profile.langs && <span className="pill pill--muted"><Icon name="languages" size="xs" /> {vet.profile.langs}</span>}
                </div>
              )}
              {vet.profile.team.length > 0 && <div className="vt-team">{vet.profile.team.map((x, i) => <span key={i}>{x.img && <img src={x.img} alt="" />}<span><b>{x.name}</b><small>{x.role}</small></span></span>)}</div>}
              {/* its free times as «Записи» has them (hours, closed days, every visit booked) — the next 3 working days */}
              {(() => {
                const free = freeAlternatives(p.id, 'vet', ymd(new Date()), slotLen('vet'), null, { days: 3, look: 14, max: 6 });
                const dayL = (iso) => { const x = new Date(iso + 'T12:00'); return new Intl.DateTimeFormat(f.locale, { weekday: 'short', day: 'numeric', month: 'short' }).format(x); };
                const hh = (x) => `${String(x.getHours()).padStart(2, '0')}:${String(x.getMinutes()).padStart(2, '0')}`;
                return (
                  <div className="vt-free">
                    <p className="dash-label" style={{ margin: 0 }}>{t('vet.o.freeH')}</p>
                    {free.length ? free.map((x) => <div key={x.iso} className="vt-free__day"><b>{dayL(x.iso)}</b>{x.times.map((s) => <span key={+s.start}>{hh(s.start)}</span>)}</div>)
                      : <p className="muted" style={{ fontSize: '.8rem', margin: 0 }}>{t('vet.o.freeNone')}</p>}
                    <p className="muted" style={{ fontSize: '.75rem', margin: 0 }}>{t('vet.o.freeHow')}</p>
                  </div>
                );
              })()}
              {vet.profile.photos.length > 0 && <div className="vt-pro__gal">{vet.profile.photos.slice(0, 3).map((x, i) => <img key={i} src={x} alt="" />)}</div>}
            </div>
          ) : p?.svcs.length > 0 && (
            <div className="dash-pro__svcs">
              {p.svcs.map((k) => <span key={k} className="pill pill--muted"><Icon name={SERVICES[k].icon} size="xs" /> {f.svcName(k)} · {f.priceLabel(p.offers[k])}{p.offers[k].min ? ' · ' + t('dash.inv.minN', { n: p.offers[k].min }) : ''}</span>)}
            </div>
          )}

          <div className="dash-facts">
            {!p?.svcs.length && <div><small>{t('dash.pro.price')}</small><b>{f.priceLabel(price)}</b></div>}
            <div><small>{t('dash.pro.reply')}</small><b>{t('dash.pro.replyVal')}</b></div>
            {dist != null && <div><small>{t('dash.pro.distance')}</small><b>{t('dash.pro.km', { n: f.num(Math.round(dist * 10) / 10) })}</b></div>}
            <div><small>{t('dash.pro.withYou')}</small><b>{t('dash.pro.doneN', { n: done })}</b></div>
          </div>

          {p?.verified && (
            <div className="dash-policy dash-policy--ok">
              <Icon name="shield-check" size="sm" /><span><b>{t('dash.pro.verifiedTitle')}</b>{t('dash.pro.verified')}</span>
            </div>
          )}
        </div>

        <div className="dash-pro__col">
          {current && (
            <div>
              <p className="dash-label">{t('dash.pro.discussing')}</p>
              <div className="dash-summary"><Icon name="clipboard-list" />
                <div><b>{f.svcName(current.svc)} · {current.pet}</b><small>{f.dateRange(current.from, current.to)} · {current.time}</small></div>
              </div>
            </div>
          )}

          <div>
            <p className="dash-label">{t('dash.pro.history')}</p>
            {history.length ? (
              <div className="dash-pro__hist">
                {history.slice(0, current ? 2 : 3).map((r) => (
                  <div key={r.id}>
                    <span><b>{f.svcName(r.svc)} · {r.pet}</b><small>{f.dateRange(r.from, r.to)}</small></span>
                    <StatusPill r={r} />
                  </div>
                ))}
              </div>
            ) : <p className="muted" style={{ fontSize: '.875rem' }}>{t('dash.pro.noHistory')}</p>}
          </div>

          {/* my reviews of this provider and their answers (a reply notification opens this profile) */}
          {myReviews.length > 0 && (
            <div>
              <p className="dash-label">{t('dash.pro.myReviews')}</p>
              <div className="dash-myrevs">
                {myReviews.map((r) => (
                  <div key={r.id} className="dash-myrev">
                    <div className="dash-myrev__top"><span className="dash-myrev__stars">{'★'.repeat(Math.round(r.rating || 0))}</span><small>{f.svcName(r.svc)} · {f.shortDate(r.date)}</small></div>
                    {r.text && <p>{r.text}</p>}
                    {r.reply && <p className="dash-req__note dash-req__reply"><b>{t('rev.replyOf', { name })}</b> — {r.reply}</p>}
                  </div>
                ))}
              </div>
            </div>
          )}

          {VET_PLANS && vet && vet.plans.some((x) => x.on) && (
            <div>
              <p className="dash-label">{t('vet.o.plans')}</p>
              <div className="vt-pro__plans">
                {vet.plans.filter((x) => x.on).map((x) => {
                  const mine = onPlan(x.id);
                  return (
                    <div key={x.id} className={x.top ? 'is-top' : ''}>
                      <span><b>{planName(t, x)} · {f.money(x.price)}{t('vet.o.perMonthShort')}</b><small>{x.items.slice(0, 3).map((i) => itemName(t, i)).join(' · ')}</small></span>
                      {mine.length ? <span className="pill pill--accent"><Icon name="check" size="xs" /> {mine.map((k) => k.pet?.name).join(', ')}</span>
                        : <button type="button" className="btn btn--line btn--xs" onClick={() => d.openVetPlan(p.id, x.id)}>{t('vet.o.signBtn')}</button>}
                    </div>
                  );
                })}
              </div>
            </div>
          )}
          {vet && vet.insurance.on && d.pets.some((x) => !insuredPet(d.uid, x.name, vetStore)) && (
            <button type="button" className="vt-insure vt-insure--btn" onClick={() => d.openVetIns(p.id)}><Icon name="shield-plus" size="sm" />
              <span><b>{t('vet.o.insT')}</b><small>{t('vet.o.insFrom', { amount: f.money(14) })}</small></span><Icon name="chevron-right" size="sm" /></button>
          )}

          {p && !canInvite && <p className="muted" style={{ fontSize: '.8rem' }}>{t(paused ? 'dash.inv.paused' : 'dash.inv.notAvailable', { name: p.name })}</p>}
        </div>
      </div>
      <div className="dash-modal__foot">
        <button type="button" className="btn btn--line btn--sm" onClick={write}><Icon name="message-circle" size="sm" /> {t('dash.pro.write')}</button>
        <button type="button" className="btn btn--primary btn--sm" disabled={!canInvite} onClick={() => d.openInvite(p.slug, c?.id)}>
          <Icon name={vet ? 'stethoscope' : 'calendar-plus'} size="sm" /> {t(vet ? 'vet.o.describe' : 'dash.inv.offer')}
        </button>
      </div>
    </Modal>
  );
}
