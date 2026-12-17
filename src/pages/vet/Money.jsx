/* Vet clinic — income of a month («Доходы», variant A of vet_cabinet_1.html): the payout up front (how much, when, to which
   account), the money in two streams — through PetPals (online visits − fee, + insurance bonus, − the fee for visits paid at
   the clinic) and paid at the clinic (already the clinic's, only for the records) —, six months of visits, what needs attention
   (visits the owner has not confirmed, estimates without a booking) and every operation with filters, search and a CSV report. */
import { useMemo, useState } from 'react';
import Icon from '../../components/Icon.jsx';
import ShowMore, { useShowMore } from '../../components/ShowMore.jsx';
import { useDash, useFmt } from '../dashboard/shared.jsx';
import { FEE, INS_BONUS, VET_INSURANCE, VET_PLANS, VISIT_FEE, r2, useVet } from '../../lib/vet.js';
import { ymd } from '../../lib/utils.js';
import { payoutLabel } from '../../lib/payout.js';
import { capFirst } from '../provider/shared.jsx';

const monthStart = (back) => { const x = new Date(); x.setDate(1); x.setHours(0, 0, 0, 0); x.setMonth(x.getMonth() - back); return x; };
const sum = (list, fn) => r2(list.reduce((s, x) => s + fn(x), 0));

/** one month of the clinic's money (back = 0 this month, 1 last month…) */
function monthOf(v, id, back) {
  const from = monthStart(back);
  const to = new Date(from); to.setMonth(to.getMonth() + 1);
  const inM = (ts) => ts >= from.getTime() && ts < to.getTime();
  const fee = FEE();
  const visits = v.cases.filter((c) => c.clinicId === id && c.status === 'closed' && c.final && inM(c.final.at));
  const online = visits.filter((c) => c.booking?.pay === 'online');
  const clinic = visits.filter((c) => c.booking?.pay !== 'online');
  const clinicOk = clinic.filter((c) => c.settle?.confirmedAt);
  // a bill confirmed by itself above the hold: only the hold was charged online (the clinic asks for the rest itself)
  const onlineGot = (c) => (c.settle?.extraDue ? c.settle.charged : c.final.total);
  // what a late cancel / no-show left the clinic out of the card hold
  const fees = v.cases.filter((c) => c.clinicId === id && c.status === 'cancelled' && c.cancelFee > 0 && inM(c.cancelledAt));
  // contracts are switched off (VET_PLANS): their monthly payments only count when they are on
  const plans = (VET_PLANS ? v.contracts : []).filter((k) => k.clinicId === id && k.paid && k.since < to.getTime() && (k.status === 'active' || (k.cancelledAt || 0) >= from.getTime()));
  const policies = VET_INSURANCE ? v.policies.filter((p) => p.clinicId === id && inM(p.at)) : [];
  const r = {
    from, to,
    onlineSum: sum(online, onlineGot), feeSum: sum(fees, (c) => c.cancelFee), clinicSum: sum(clinic, (c) => c.final.total), planSum: sum(plans, (k) => k.plan.price),
    nOnline: online.length, nClinic: clinic.length, nClinicWait: clinic.length - clinicOk.length, nVisits: visits.length,
    feeVisits: r2(clinicOk.length * VISIT_FEE), nClinicOk: clinicOk.length,
    bonus: r2(policies.length * INS_BONUS), nPolicies: policies.length,
  };
  r.feeOnline = r2(r.onlineSum * fee);
  r.feePlans = r2(r.planSum * fee);
  r.feeCancel = r2(r.feeSum * fee);
  r.payout = r2(r.onlineSum - r.feeOnline + r.planSum - r.feePlans + r.feeSum - r.feeCancel - r.feeVisits + r.bonus);
  r.turnover = r2(r.onlineSum + r.clinicSum);
  r.rows = [
    ...visits.map((c) => {
      const isOnline = c.booking?.pay === 'online';
      return { id: c.id, ts: c.final.at, pet: c.pet?.name || '', img: c.pet?.img, owner: c.owner?.name || '', how: isOnline ? 'online' : 'clinic', sum: isOnline ? onlineGot(c) : c.final.total, auto: !!c.settle?.auto,
        fee: isOnline ? r2(onlineGot(c) * fee) : VISIT_FEE, wait: !!(c.settle?.need && !c.settle?.confirmedAt), feeLater: !isOnline && !c.settle?.confirmedAt };
    }),
    ...fees.map((c) => ({ id: c.id, ts: c.cancelledAt, pet: c.pet?.name || '', img: c.pet?.img, owner: c.owner?.name || '', how: c.noShow ? 'noshow' : 'late', sum: c.cancelFee, fee: r2(c.cancelFee * fee) })),
    ...plans.map((k) => ({ ts: Math.max(k.since, from.getTime()), pet: k.pet?.name || '', img: k.pet?.img, owner: k.owner?.name || '', how: 'plan', sum: k.plan.price, fee: r2(k.plan.price * fee) })),
    ...policies.map((p) => ({ ts: p.at, pet: p.pet?.name || '', img: p.pet?.img, owner: p.owner?.name || '', how: 'ins', tier: p.tier, sum: 0, fee: -INS_BONUS })),
  ].sort((a, b) => b.ts - a.ts);
  return r;
}

export default function Money() {
  const d = useDash();
  const f = useFmt();
  const { t } = f;
  const id = d.me.id;
  const v = useVet();
  const [back, setBack] = useState(0);
  const [flt, setFlt] = useState('all');
  const [q, setQ] = useState('');
  const [hist, setHist] = useState(false);
  const m = useMemo(() => monthOf(v, id, back), [v, id, back]);
  // six months up to the shown one, for the bars and the payout history
  const six = useMemo(() => [5, 4, 3, 2, 1, 0].map((i) => monthOf(v, id, back + i)), [v, id, back]);
  const past = useMemo(() => [1, 2, 3, 4, 5, 6].map((i) => monthOf(v, id, back + i)), [v, id, back]);

  const monthLong = (x) => new Intl.DateTimeFormat(f.locale, { month: 'long', year: 'numeric' }).format(x);
  const monthOnly = (x) => new Intl.DateTimeFormat(f.locale, { month: 'long' }).format(x);
  const monthShort = (x) => new Intl.DateTimeFormat(f.locale, { month: 'short' }).format(x);
  const payDayOf = (x) => { const p = new Date(x.from); p.setMonth(p.getMonth() + 1); p.setDate(15); return p; };
  const payDay = payDayOf(m);
  const paid = payDay < new Date();
  const today = new Date();
  const total = new Date(m.to.getTime() - 864e5).getDate();
  const dayN = back === 0 ? today.getDate() : total;
  const pct = Math.round(FEE() * 100);
  const pm = d.account?.payout;

  const counts = { all: m.rows.length, online: m.rows.filter((r) => r.how === 'online').length, clinic: m.rows.filter((r) => r.how === 'clinic').length, ins: m.rows.filter((r) => r.how === 'ins').length, wait: m.rows.filter((r) => r.wait).length };
  const norm = (s) => String(s || '').toLowerCase();
  const shown = m.rows.filter((r) => (flt === 'all' || (flt === 'wait' ? r.wait : r.how === flt)) && (!q.trim() || norm(`${r.pet} ${r.owner}`).includes(norm(q.trim()))));
  const rowsMore = useShowMore(shown, 5); // the history grows every month: 5 first, the rest scrolls inside its box
  const max = Math.max(1, ...six.map((x) => x.turnover));

  const howPill = (r) => (r.how === 'ins'
    ? <span className="pill pill--teal">{t('vet.m2.insT', { tier: t('vet.i.t.' + r.tier) })}</span>
    : <span className={`pill ${r.how === 'online' ? 'pill--accent' : r.how === 'plan' || r.how === 'late' || r.how === 'noshow' ? 'pill--amber' : 'pill--lilac'}`}>{t('vet.m.how.' + r.how)}</span>);

  function report() {
    const esc = (x) => `"${String(x).replace(/"/g, '""')}"`;
    const head = [t('vet.m.th.date'), t('vet.m2.th.who'), t('vet.m.th.how'), t('vet.m.th.sum'), t('vet.m2.th.fee'), t('vet.m.th.you')];
    const lines = m.rows.map((r) => [ymd(new Date(r.ts)), `${r.pet} · ${r.owner}`, t('vet.m.how.' + r.how), r.sum.toFixed(2),
      r.how === 'clinic' && r.feeLater ? '' : (-r.fee).toFixed(2), r.how === 'clinic' ? '' : (r.sum - r.fee).toFixed(2)]);
    const csv = [head, ...lines, [], [t('vet.m2.next'), '', '', '', '', m.payout.toFixed(2)]].map((l) => l.map(esc).join(';')).join('\n');
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob(['﻿' + csv], { type: 'text/csv;charset=utf-8' }));
    a.download = `petpals-${ymd(m.from).slice(0, 7)}.csv`;
    a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  }

  return (
    <section className="dash-view vt">
      <div className="dash-head">
        <div><h1 className="dash-h1">{t('vet.m.title')}</h1><p className="muted">{t('vet.m2.lead')}</p></div>
        <div className="vt-row" style={{ flexWrap: 'wrap' }}>
          <span className="vt-seg vt-m2-month">
            <button type="button" aria-label={t('vet.m2.prev')} onClick={() => setBack(back + 1)}><Icon name="chevron-left" size="sm" /></button>
            <b>{capFirst(monthLong(m.from))}</b>
            <button type="button" aria-label={t('vet.m2.nextM')} disabled={back === 0} onClick={() => setBack(Math.max(0, back - 1))}><Icon name="chevron-right" size="sm" /></button>
          </span>
          <button type="button" className="btn btn--line" onClick={report} disabled={!m.rows.length}><Icon name="download" size="sm" /> {t('vet.m2.report')}</button>
        </div>
      </div>

      <div className="vt-m2-top">
        <div className="card card--line vt-m2-hero">
          <span className="vt-m2-lbl">{t(paid ? 'vet.m2.done' : 'vet.m2.next')}</span>
          <b className="vt-m2-big">{f.money2(m.payout)}</b>
          <p className="vt-m2-when"><Icon name="calendar-check" size="sm" /> {paid ? t('vet.m2.paidOn', { date: f.longDate(ymd(payDay)) }) : t('vet.m2.when', { date: f.longDate(ymd(payDay)), month: monthOnly(m.from) })}</p>
          <div className="vt-m2-prog"><i style={{ width: `${Math.round((dayN / total) * 100)}%` }} /></div>
          <div className="vt-m2-progl"><span>1</span><span>{t('vet.m2.dayOf', { n: dayN, total })}</span><span>{total}</span></div>
          <div className="vt-m2-bank">
            <Icon name="landmark" size="sm" />
            <span>{pm ? `${t('vet.m2.bank')} · ${payoutLabel(pm, t)}` : t('vet.m2.noBank')}</span>
            <button type="button" className="btn btn--line btn--xs" onClick={d.openBank}>{pm ? t('vet.m2.change') : t('vet.m2.addBank')}</button>
          </div>
        </div>
        <div className="vt-m2-streams">
          <div className="card card--line vt-m2-stream">
            <div className="vt-m2-sh"><span className="vt-m2-ic is-g"><Icon name="credit-card" size="sm" /></span><div><span className="vt-m2-lbl">{t('vet.m2.via')}</span><small>{t('vet.m2.viaD')}</small></div><b>{f.money2(m.payout)}</b></div>
            <div className="vt-m2-lines">
              <div><span>{t('vet.m2.onlineN', { n: m.nOnline })}</span><span>{f.money2(m.onlineSum)}</span></div>
              {m.feeOnline > 0 && <div><span>{t('vet.m2.fee', { pct })}</span><span className="vt-neg">−{f.money2(m.feeOnline)}</span></div>}
              {VET_PLANS && m.planSum > 0 && <div><span>{t('vet.m.plans')}</span><span>{f.money2(r2(m.planSum - m.feePlans))}</span></div>}
              {m.feeSum > 0 && <div><span>{t('vet.m2.cancelN', { n: m.rows.filter((r) => r.how === 'late' || r.how === 'noshow').length })}</span><span className="vt-pos">+{f.money2(m.feeSum - m.feeCancel)}</span></div>}
              {m.nPolicies > 0 && <div><span>{t('vet.m2.bonusN', { n: m.nPolicies })}</span><span className="vt-pos">+{f.money2(m.bonus)}</span></div>}
              {m.nClinicOk > 0 && <div><span>{t('vet.m2.visitFee', { n: m.nClinicOk, fee: f.money(VISIT_FEE) })}</span><span className="vt-neg">−{f.money2(m.feeVisits)}</span></div>}
            </div>
          </div>
          <div className="card card--line vt-m2-stream">
            <div className="vt-m2-sh"><span className="vt-m2-ic is-l"><Icon name="store" size="sm" /></span><div><span className="vt-m2-lbl">{t('vet.m2.atClinic')}</span><small>{t('vet.m2.atClinicD')}</small></div><b>{f.money2(m.clinicSum)}</b></div>
            <div className="vt-m2-lines">
              <div><span>{t('vet.m2.visitsN', { n: m.nClinic })}</span><span>{f.money2(m.clinicSum)}</span></div>
              {m.nClinicWait > 0 && <div><span>{t('vet.m2.waitOk')}</span><span className="pill pill--amber">{m.nClinicWait}</span></div>}
            </div>
          </div>
        </div>
      </div>

      {/* six months: the bars on the left, the picked month's figures as big tiles on the right */}
      <div className="card card--line vt-m2-six">
        <div className="vt-stack" style={{ minWidth: 0 }}>
          <div className="vt-row vt-row--between"><h3>{t('vet.m2.months')}</h3><span className="muted" style={{ fontSize: '.78rem' }}>{t('vet.m2.monthsD')}</span></div>
          <div className="vt-m2-bars">
            {six.map((x, i) => (
              <button key={i} type="button" className={i === 5 ? 'is-cur' : ''} onClick={() => setBack(back + 5 - i)} aria-label={monthLong(x.from)}>
                <b className={x.turnover ? '' : 'is-none'}>{f.money(x.turnover || 0)}</b>
                {/* every month has a faint track: an empty month reads as «0 €», not as a hole */}
                <span className="vt-m2-track"><i style={{ height: `${x.turnover ? Math.max(4, (x.turnover / max) * 100) : 0}%` }} /></span>
                <small>{monthShort(x.from)}</small>
              </button>
            ))}
          </div>
        </div>
        <div className="vt-m2-kpis">
          <p className="vt-m2-lbl">{monthLong(six[5].from)}</p>
          <div><small>{t('vet.m2.avg')}</small><b>{m.nVisits ? f.money(r2(m.turnover / m.nVisits)) : '—'}</b></div>
          <div><small>{t('vet.m2.visits')}</small><b>{m.nVisits}</b></div>
          <div><small>{t('vet.m2.onlineShare')}</small><b>{m.nVisits ? `${Math.round((m.nOnline / m.nVisits) * 100)} %` : '—'}</b>
            {m.nVisits > 0 && <i className="vt-m2-share"><span style={{ width: `${Math.round((m.nOnline / m.nVisits) * 100)}%` }} /></i>}</div>
        </div>
      </div>

      <div className="card card--line vt-stack">
        <div className="vt-row vt-row--between" style={{ flexWrap: 'wrap', gap: '.6rem' }}>
          <h3>{t('vet.m2.ops')}</h3>
          <div className="vt-row" style={{ flexWrap: 'wrap', gap: '.5rem' }}>
            <div className="dash-chips">
              {['all', 'online', 'clinic', 'ins', 'wait'].filter((k) => k === 'all' || counts[k] > 0).map((k) => (
                <button key={k} type="button" className="chip chip--sm" aria-pressed={flt === k} onClick={() => setFlt(k)}>{t('vet.m2.f.' + k)} <span className="muted">{counts[k]}</span></button>
              ))}
            </div>
            <label className="vt-m2-search"><Icon name="search" size="sm" /><input type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder={t('vet.m2.search')} aria-label={t('vet.m2.search')} /></label>
          </div>
        </div>
        {shown.length ? (
          <div className="vt-table vt-m2-table"><div className="vt-m2-scroll"><table>
            <thead><tr><th>{t('vet.m.th.date')}</th><th>{t('vet.m2.th.who')}</th><th>{t('vet.m.th.how')}</th><th className="is-r">{t('vet.m.th.sum')}</th><th className="is-r">{t('vet.m2.th.fee')}</th><th className="is-r">{t('vet.m.th.you')}</th></tr></thead>
            <tbody>{rowsMore.rows.map((r, i) => (
              <tr key={i} className={r.id ? 'is-link' : ''} onClick={r.id ? () => d.openVetCase(r.id) : undefined}>
                <td>{f.shortDate(ymd(new Date(r.ts)))}</td>
                <td><span className="vt-m2-who">{r.img ? <img src={r.img} alt="" /> : <span className="vt-m2-ic is-t"><Icon name="paw-print" size="xs" /></span>}<span>{r.pet}<small>{r.owner}</small></span></span></td>
                <td><span className="vt-m2-how">{howPill(r)}{r.wait && <span className="pill pill--amber">{t('vet.m2.waitPill')}</span>}{r.auto && <span className="pill pill--muted">{t('vet.m2.autoPill')}</span>}</span></td>
                <td className="is-r">{r.sum ? f.money2(r.sum) : '—'}</td>
                <td className={`is-r ${r.fee > 0 && !r.feeLater ? 'vt-neg' : r.fee < 0 ? 'vt-pos' : 'muted'}`}>
                  {r.fee < 0 ? t('vet.m2.bonus') : r.feeLater ? <>−{f.money2(r.fee)} <small>{t('vet.m2.afterOk')}</small></> : `−${f.money2(r.fee)}`}
                </td>
                <td className="is-r">{r.how === 'clinic' ? <span className="muted">{t('vet.m.atClinic')}</span> : <b>{f.money2(r.sum - r.fee)}</b>}</td>
              </tr>
            ))}</tbody>
          </table></div><ShowMore more={rowsMore} /></div>
        ) : <p className="muted">{m.rows.length ? t('vet.m2.nothing') : t('vet.m.none')}</p>}
        <div className="vt-row vt-row--between" style={{ flexWrap: 'wrap', gap: '.6rem' }}>
          <p className="vt-note" style={{ margin: 0 }}><Icon name="info" size="sm" /> {t('vet.m2.note', { pct, fee: f.money(VISIT_FEE) })}</p>
          <button type="button" className="btn btn--line btn--xs" aria-expanded={hist} onClick={() => setHist(!hist)}><Icon name="history" size="xs" /> {t('vet.m2.history')}</button>
        </div>
        {hist && (
          <div className="vt-m2-hist">
            {past.map((x) => { const pd = payDayOf(x); const done = pd < today; return (
              <div key={x.from.getTime()}><span>{capFirst(monthLong(x.from))}</span><small>{done ? t('vet.m2.paidOn', { date: f.shortDate(ymd(pd)) }) : t('vet.m2.comes', { date: f.shortDate(ymd(pd)) })}</small><b>{f.money2(x.payout)}</b></div>
            ); })}
          </div>
        )}
      </div>
    </section>
  );
}
