/* Earnings: totals, 8-week chart, payout account + instant payout, transactions with CSV export. */
import { useState } from 'react';
import Icon from '../../../components/Icon.jsx';
import ShowMore, { useShowMore } from '../../../components/ShowMore.jsx';
import { payoutIcon, payoutLabel } from '../../../lib/payout.js';
import { companyOf, payoutReady } from '../../../lib/company.js';
import { ymd } from '../../../lib/utils.js';
import { useDash, useFmt } from '../../dashboard/shared.jsx';
import { earningsOf, nextFriday, ownerOf } from '../shared.jsx';

/* held: job not done yet · awaiting: done, the owner confirms · disputed: owner reported a problem ·
   pending: available to withdraw · paid: paid out (see lib/payments.js)
   Colours: green = money (solid: ready to withdraw, soft: paid out) · grey = waiting · lilac = the owner confirms ·
   red = a problem. Orange is kept for boarding only. */
// status → icon (colour comes from .pro-tx--<status>); the title explains where the money is
const ST_ICON = { held: 'lock', awaiting: 'hourglass', pending: 'wallet', paid: 'check', direct: 'banknote', disputed: 'alert-triangle' };

export default function Earnings() {
  const f = useFmt();
  const d = useDash();
  const txs = [...d.transactions].sort((a, b) => String(b[0]).localeCompare(String(a[0]))); // newest first
  const txMore = useShowMore(txs, 4); // the latest operations; the rest behind "Show N more" (folds from 7 rows, like the owner payments)
  const { t } = f;
  // demo history + this session + real jobs paid through PetPals (see earningsOf)
  const { weeks, week, month, total } = earningsOf(d);
  const max = Math.max(1, ...weeks.map((w) => w.amount)); // all zero (new account) → flat bars, not NaN
  const pm = d.account.payout;
  const biz = companyOf(d.me?.id);
  const bizReady = payoutReady(biz);

  function exportCsv() {
    const rows = [[t('dash.pay.date'), t('dash.pay.service'), t('pro.earn.client'), t('dash.pay.amount'), t('dash.pay.status')],
      ...txs.map(([date, svc, owner, amount, st]) => [date, f.svcName(svc), ownerOf(owner).name, f.money2(amount), t('pro.earn.st.' + st)])];
    const csv = rows.map((r) => r.map((c) => `"${String(c).replace(/"/g, '""')}"`).join(',')).join('\n');
    const url = URL.createObjectURL(new Blob(['﻿' + csv], { type: 'text/csv;charset=utf-8' }));
    const a = document.createElement('a');
    a.href = url; a.download = `petpals-earnings-${ymd(new Date())}.csv`;
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    d.toast(t('pro.toast.exported'));
  }

  const stats = [
    ['pro.earn.week', week, 'wallet', 'tile--accent'],
    ['pro.earn.month', month, 'calendar-days', 'tile--secondary'],
    ['pro.earn.total', total, 'banknote', 'tile--muted'],
  ]; // what is ready to withdraw is shown once — next to the payout button

  return (
    <section className="dash-view">
      <div className="dash-head">
        <div><h1 className="dash-h1">{t('pro.nav.earnings')}</h1><p className="dash-lead">{t('pro.earn.lead')} {t('pro.earn.feeNote', { pct: Math.round(d.rules.fee * 100) })}</p></div>
      </div>

      <div className="pro-stats pro-stats--3">
        {stats.map(([k, v, ic, tile]) => (
          <div key={k} className="card card--line pro-stat">
            <span className="pro-stat__top"><span className={`tile ${tile}`}><Icon name={ic} /></span></span>
            <b>{f.money(v)}</b><span>{t(k)}</span>
          </div>
        ))}
      </div>

      <div className="pro-grid">
        <WeeksChart weeks={weeks} max={max} />

        <section className="card card--line pro-panel">
          <h2 className="dash-h2" style={{ marginBottom: '1rem' }}>{t('pro.earn.account')}</h2>
          {pm ? (
            <div className="pro-bank">
              <span className="tile tile--muted"><Icon name={payoutIcon(pm)} /></span>
              <div style={{ flex: 1, minWidth: 0 }}>
                <b style={{ overflowWrap: 'anywhere' }}>{payoutLabel(pm, t)}</b>
                <p className="muted" style={{ fontSize: '.8rem' }}>{[pm.holder, t('pro.payout.next', { date: f.shortDate(ymd(nextFriday())) })].filter(Boolean).join(' · ')}</p>
              </div>
              <button type="button" className="link-btn" onClick={d.openBank}><Icon name="pencil" size="sm" /> {t('pro.bank.edit')}</button>
            </div>
          ) : (
            <div className="pro-bank">
              <span className="tile tile--muted"><Icon name="landmark" /></span>
              <div style={{ flex: 1, minWidth: 0 }}><b>{t('pro.bank.none')}</b><p className="muted" style={{ fontSize: '.8rem' }}>{t('pro.bank.needed')}</p></div>
              <button type="button" className="btn btn--line btn--sm" onClick={d.openBank}><Icon name="plus" size="sm" /> {t('pro.bank.add')}</button>
            </div>
          )}
          {/* a company is paid out only with its Y-tunnus (business verification, receipts, the tax report) */}
          {!bizReady && (
            <div className="biz-warn">
              <Icon name="building-2" size="sm" />
              <div><b>{t('biz.warnT')}</b><p>{t('biz.warnD')}</p></div>
              <button type="button" className="btn btn--soft btn--xs" onClick={() => d.go('profile')}>{t('biz.warnBtn')}</button>
            </div>
          )}
          <div className="pro-payout">
            <span className="tile tile--accent"><Icon name="banknote" /></span>
            <div style={{ flex: 1 }}><small>{t('pro.earn.pending')}</small><b>{f.money2(d.pending)}</b></div>
          </div>
          <button type="button" className="btn btn--primary btn--sm" style={{ width: '100%', marginTop: '1rem' }} onClick={d.openPayout} disabled={!d.pending || !pm || !bizReady}>
            <Icon name="zap" size="sm" /> {t('pro.earn.instant')}
          </button>
        </section>
      </div>

      <div className="dash-row" style={{ marginTop: '1.5rem' }}>
        <h2 className="dash-h2">{t('pro.earn.history')}</h2>
        <button type="button" className="link-btn" onClick={exportCsv}><Icon name="download" size="sm" /> {t('pro.earn.export')}</button>
      </div>
      <div className="card card--line dash-table-wrap">
        <table className="dash-table dash-table--tight">
          <thead><tr>
            <th>{t('dash.pay.date')}</th><th>{t('dash.pay.service')}</th><th>{t('pro.earn.client')}</th>
            <th className="num">{t('dash.pay.amount')}</th><th>{t('dash.pay.status')}</th>
          </tr></thead>
          <tbody>
            {txMore.rows.map(([date, svc, owner, amount, st], i) => (
              <tr key={i}>
                <td className="muted" data-label={t('dash.pay.date')}>{f.shortDate(date)}</td>
                <td className="dash-table__title"><b>{f.svcName(svc)}</b></td>
                <td data-label={t('pro.earn.client')}>{ownerOf(owner).name}</td>
                <td className="num" data-label={t('dash.pay.amount')}>+{f.money2(amount)}</td>
                <td data-label={t('dash.pay.status')}><span className={`pro-tx pro-tx--${st}`} title={t('pro.earn.hint.' + st)}><Icon name={ST_ICON[st] || 'circle'} size="xs" />{t('pro.earn.st.' + st)}</span>
                  {/* the owner reported a problem: settle it here (give money back, all or a part) */}
                  {st === 'disputed' && String(owner).startsWith('m-') && (
                    <button type="button" className="btn btn--soft btn--xs" style={{ marginLeft: '.4rem' }} onClick={() => d.setModal({ resolve: String(owner).slice(2) })}>{t('dsp.resolveBtn')}</button>
                  )}</td>
              </tr>
            ))}
          </tbody>
        </table>
        <ShowMore more={txMore} />
      </div>
    </section>
  );
}

/* Earnings by week — one series, so one colour and no legend (the title says what it is):
   the headline (this week + change against last week + the weekly average) above a column chart with a recessive
   grid and rounded money ticks on the left; columns ≤ 24px with a 4px rounded top; only this week carries its value
   (the rest: the axis and a hover / focus tooltip with the week's dates). Colour #2f9f47 on the card surface checked
   with the dataviz validator (dark mode: lightness, chroma, contrast ≥ 3:1 — all pass). */
function WeeksChart({ weeks, max }) {
  const f = useFmt();
  const { t } = f;
  const [hover, setHover] = useState(null);
  const n = weeks.length;
  const cur = weeks[n - 1]?.amount || 0;
  const prev = weeks[n - 2]?.amount || 0;
  const trend = prev > 0 ? Math.round((cur / prev - 1) * 100) : null;
  const avg = n ? Math.round(weeks.reduce((s, w) => s + w.amount, 0) / n) : 0;
  // clean ticks: 0 and 3 steps of a round number (50 / 100 / 200 / 250 / 500 …) up to the top
  const step = [10, 20, 25, 50, 100, 200, 250, 500, 1000, 2000, 2500, 5000].find((s) => s * 3 >= max) || Math.ceil(max / 3);
  const top = step * 3;
  const ticks = [3, 2, 1, 0].map((k) => k * step);
  const empty = weeks.every((w) => !w.amount);
  const range = (start) => { const e = new Date(start); e.setDate(e.getDate() + 6); return f.dateRange(ymd(start), ymd(e)); };

  return (
    <section className="card card--line pro-panel ech">
      <div className="ech__head">
        <div>
          <h2 className="dash-h2">{t('pro.earn.chart')}</h2>
          <p className="ech__sub">{t('cab.earn.avg', { p: f.money(avg) })}</p>
        </div>
        <div className="ech__hero">
          <b>{f.money(cur)}</b>
          <span>{t('cab.earn.thisWeek')}{trend != null && <i className={`ech__trend${trend < 0 ? ' is-down' : ''}`}><Icon name={trend < 0 ? 'trending-down' : 'trending-up'} size="xs" />{trend >= 0 ? '+' : ''}{trend}%</i>}</span>
        </div>
      </div>

      <div className="ech__plot" onMouseLeave={() => setHover(null)}>
        <div className="ech__axis" aria-hidden="true">{!empty && ticks.map((v) => <span key={v}>{f.money(v)}</span>)}</div>
        <div className="ech__area">
          {ticks.map((v) => <span key={v} className="ech__grid" style={{ bottom: `${(v / top) * 100}%` }} />)}
          <div className="ech__cols">
            {weeks.map(({ start, amount }, i) => {
              const last = i === n - 1;
              const h = top ? (amount / top) * 100 : 0;
              return (
                <button key={i} type="button" className={`ech__col${last ? ' is-cur' : ''}${hover === i ? ' is-hover' : ''}`}
                  onMouseEnter={() => setHover(i)} onFocus={() => setHover(i)} onBlur={() => setHover(null)}
                  aria-label={`${range(start)}: ${f.money(amount)}`}>
                  <span className="ech__bar" style={{ height: `${amount ? Math.max(1.5, h) : 0}%`, animationDelay: `${i * .05}s` }}>
                    {last && amount > 0 && <b className="ech__val">{f.money(amount)}</b>}
                  </span>
                  {hover === i && (
                    <span className={`ech__tip${i > n / 2 ? ' is-left' : ''}`} style={{ bottom: `calc(${Math.min(h, 100)}% + .6rem)` }}>
                      <small>{last ? t('cab.earn.thisWeek') : range(start)}</small><b>{f.money(amount)}</b>
                    </span>
                  )}
                </button>
              );
            })}
          </div>
          {empty && <p className="ech__empty">{t('cab.earn.empty')}</p>}
        </div>
        <div className="ech__x" aria-hidden="true">
          {weeks.map(({ start }, i) => <span key={i} className={i === n - 1 ? 'is-cur' : ''}>{i === n - 1 ? t('cab.earn.now') : f.shortDate(ymd(start))}</span>)}
        </div>
      </div>
    </section>
  );
}
