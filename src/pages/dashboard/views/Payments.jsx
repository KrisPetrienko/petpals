import { useEffect, useState } from 'react';
import Icon from '../../../components/Icon.jsx';
import ShowMore, { useShowMore } from '../../../components/ShowMore.jsx';
import { bonusBalance, bonusEntries, myInvited, onBonusChange, refCode, refLink } from '../../../lib/referrals.js';
import { ls } from '../../../lib/utils.js';
import { userKey } from '../../../lib/users.js';
import { PAY_STATUS } from '../data.js';
import { useDash, useFmt } from '../shared.jsx';

export default function Payments() {
  const f = useFmt();
  const d = useDash();
  const { t } = f;
  const pays = useShowMore(d.payHistory, 6); // the latest payments; the rest behind "Show N more"
  const shownPays = pays.rows;
  // Totals from the payment history (escrow payments + demo rows): [date, svc, who, method, amount, status]
  const month = f.TODAY.slice(0, 7);
  const held = d.payHistory.filter((x) => x[5] === 'held');
  const heldSum = held.reduce((s, x) => s + x[4], 0);
  const spent = d.payHistory.filter((x) => x[5] === 'paid' && x[0].startsWith(month)).reduce((s, x) => s + x[4], 0);
  const bonus = useBonus(d.uid);
  // «Invite a friend» folds to one line; remembered per user, the «Bonuses» tile link opens it
  const refKey = userKey(d.uid, 'refOpen');
  const [refOpen, setRefOpenRaw] = useState(() => ls.get(refKey, false));
  const setRefOpen = (v) => { setRefOpenRaw(v); ls.set(refKey, v); };
  const invitedMore = useShowMore(bonus.invited, 4);
  const entriesMore = useShowMore(bonus.entries, 5);
  const refunded = d.payHistory.filter((x) => x[5] === 'refund' && x[0].startsWith(month)).reduce((s, x) => s + x[4], 0);

  /* The history as a CSV file (opens in Excel / Numbers / Sheets): date, service, provider, method, amount, status */
  function exportCsv() {
    if (!d.payHistory.length) { d.toast(t('dash.pay.exportEmpty')); return; }
    const cell = (v) => `"${String(v ?? '').replace(/"/g, '""')}"`;
    const head = ['dash.pay.date', 'dash.pay.service', 'dash.pay.provider', 'dash.pay.method', 'dash.pay.amount', 'dash.pay.status'].map((k) => t(k));
    const rows = d.payHistory.map(([date, svc, who, method, amount, st]) => [date, f.svcName(svc), who, method, (st === 'refund' ? -amount : amount).toFixed(2), t('dash.pay.st.' + st)]);
    const csv = '\ufeff' + [head, ...rows].map((r) => r.map(cell).join(';')).join('\r\n'); // BOM + ";" so Excel opens it right
    const url = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' }));
    const a = Object.assign(document.createElement('a'), { href: url, download: `petpals-payments-${f.TODAY}.csv` });
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    d.toast(t('dash.pay.exported'));
  }

  function setDefault(i) {
    d.setPayMethods((ms) => ms.map((m, k) => ({ ...m, def: k === i })));
    d.toast(t('dash.toast.default'));
  }
  function remove(i) {
    const m = d.payMethods[i];
    d.setPayMethods((ms) => {
      const rest = ms.filter((_, k) => k !== i);
      if (m.def && rest[0]) rest[0] = { ...rest[0], def: true };
      return rest;
    });
    d.toast(t('dash.toast.removed', { m: m.wallet ? m.type : `${m.type} •••• ${m.last4}` }));
  }

  return (
    <section className="dash-view">
      <div className="dash-head">
        <div><h1 className="dash-h1">{t('dash.nav.payments')}</h1><p className="dash-lead">{t('dash.pay.lead')}</p></div>
        <button type="button" className="btn btn--primary btn--lg" onClick={() => d.openModal('pay')}><Icon name="plus" size="sm" /> <span>{t('dash.pay.add')}</span></button>
      </div>

      <div className="dash-pay-stats">
        <div className="card card--line"><p>{t('dash.pay.held')}</p><b>{f.money2(heldSum)}</b><small><Icon name="lock" size="xs" className="text-primary" /> <span>{t('dash.pay.heldCount', { n: held.length })}</span></small></div>
        <div className="card card--line"><p>{t('dash.pay.spent')}</p><b>{f.money2(spent)}</b><small>{refunded ? t('dash.pay.refundedMonth', { amount: f.money2(refunded) }) : t('dash.pay.feeNote')}</small></div>
        <div className="card card--line"><p>{t('dash.pay.credit')}</p><b>{f.money2(bonus.balance)}</b>
          <small><button type="button" className="link-btn" style={{ fontSize: '.75rem' }} onClick={() => { setRefOpen(true); setTimeout(() => document.getElementById('ref-card')?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 0); }}>{t('ref.tileLink', { amount: f.money(d.rules.referralBonus || 0) })}</button></small></div>
      </div>

      <Referral bonus={bonus} open={refOpen} onToggle={() => setRefOpen(!refOpen)} />

      <h2 className="dash-h2" style={{ marginBottom: '.75rem' }}>{t('dash.pay.methods')}</h2>
      <div className="dash-methods">
        {d.payMethods.map((m, i) => (
          <div key={`${m.type}-${m.last4 || i}`} className="dash-method">
            <div className={`paycard paycard--${m.style}`}>
              <div className="paycard__row">{m.wallet ? <b>{m.type}</b> : <span className="paycard__chip" />}<span className="paycard__brand">{m.wallet ? '' : m.type.toUpperCase()}</span></div>
              <p className="paycard__num">{m.wallet ? t('dash.pay.connected') : '•••• ' + m.last4}</p>
              <div className="paycard__foot"><span>{m.wallet ? t('dash.pay.wallet') : m.name}</span>{m.exp && <span>{m.exp}</span>}</div>
            </div>
            <div className="dash-method__actions">
              {m.def
                ? <span className="pill pill--accent"><Icon name="star" size="xs" /> {t('dash.pay.default')}</span>
                : <button type="button" onClick={() => setDefault(i)}>{t('dash.pay.setDefault')}</button>}
              <button type="button" className="is-danger" onClick={() => remove(i)}><Icon name="trash-2" size="xs" /> {t('dash.remove')}</button>
            </div>
          </div>
        ))}
        <button type="button" className="dash-add dash-add--card" onClick={() => d.openModal('pay')}><Icon name="plus-circle" size="lg" />{t('dash.pay.addMethod')}</button>
      </div>

      <div className="dash-row">
        <h2 className="dash-h2">{t('dash.pay.history')}</h2>
        <button type="button" className="link-btn" onClick={exportCsv}><Icon name="download" size="sm" /> <span>{t('dash.pay.export')}</span></button>
      </div>
      <div className="card card--line dash-table-wrap">
        <table className="dash-table dash-table--compact">
          <thead><tr>
            <th>{t('dash.pay.date')}</th><th>{t('dash.pay.service')}</th><th>{t('dash.pay.provider')}</th>
            <th>{t('dash.pay.method')}</th><th className="num">{t('dash.pay.amount')}</th><th>{t('dash.pay.status')}</th>
          </tr></thead>
          <tbody>
            {!d.payHistory.length && <tr><td colSpan={6} className="muted dash-table__empty">{t('dash.pay.empty')}</td></tr>}
            {shownPays.map(([date, svc, who, method, amount, st], i) => (
              <tr key={i}>
                <td className="muted" data-label={t('dash.pay.date')}>{f.shortDate(date)}</td>
                <td className="dash-table__title"><b>{f.svcName(svc)}</b></td>
                <td data-label={t('dash.pay.provider')}>{who}</td>
                <td className="muted" data-label={t('dash.pay.method')}>{method}</td>
                <td className="num" data-label={t('dash.pay.amount')}>{st === 'refund' ? '−' : ''}{f.money2(amount)}</td>
                <td data-label={t('dash.pay.status')}><span className={`pill ${PAY_STATUS[st]}`}><span className="pill__dot" />{t('dash.pay.st.' + st)}</span></td>
              </tr>
            ))}
          </tbody>
        </table>
        <ShowMore more={pays} />
      </div>
    </section>
  );
}

/** My bonus balance, history and invited friends — live (lib/referrals.js) */
function useBonus(uid) {
  const read = () => ({ balance: bonusBalance(uid), entries: bonusEntries(uid), invited: myInvited(uid) });
  const [v, setV] = useState(read);
  useEffect(() => { setV(read()); return onBonusChange(() => setV(read())); }, [uid]); // eslint-disable-line react-hooks/exhaustive-deps
  return v;
}

/* "Invite a friend": my link, how it works, who came, where my bonuses came from and went */
function Referral({ bonus, open, onToggle }) {
  const f = useFmt();
  const d = useDash();
  const { t } = f;
  const amount = f.money(d.rules.referralBonus || 0);
  const link = refLink(d.uid);
  const copy = (text) => {
    const done = () => d.toast(t('ref.copied'));
    if (navigator.clipboard?.writeText) navigator.clipboard.writeText(text).then(done, done); else done();
  };
  const share = () => {
    const data = { title: 'PetPals', text: t('ref.shareText', { amount }), url: link };
    if (navigator.share) navigator.share(data).catch(() => {}); else copy(`${data.text} ${link}`);
  };
  const day = (ts) => f.shortDate(new Date(ts).toISOString().slice(0, 10));
  return (
    <div id="ref-card" className={`card card--line ref-card${open ? ' is-open' : ''}`}>
      <h2 className="ref-card__h">
        <button type="button" className="ref-card__head" aria-expanded={open} aria-controls="ref-card-body" onClick={onToggle}>
          <span className="tile tile--accent"><Icon name="party-popper" /></span>
          <span className="ref-card__txt">
            <b>{t('ref.title', { amount })}</b>
            <span className="muted">{t('ref.lead', { amount })}</span>
          </span>
          <Icon name="chevron-down" size="sm" className="ref-card__chev" />
        </button>
      </h2>

      {open && <div id="ref-card-body" className="ref-card__body">

      <ol className="ref-steps">
        <li><b>1</b><span>{t('ref.step1')}</span></li>
        <li><b>2</b><span>{t('ref.step2', { amount })}</span></li>
        <li><b>3</b><span>{t('ref.step3', { amount })}</span></li>
      </ol>

      <div className="ref-link">
        <div className="ref-link__val"><small>{t('ref.yourLink')}</small><code>{link}</code><small className="muted">{t('ref.code')}: <b>{refCode(d.uid)}</b></small></div>
        <div className="ref-link__btns">
          <button type="button" className="btn btn--line btn--sm" onClick={() => copy(link)}><Icon name="paperclip" size="sm" /> {t('ref.copy')}</button>
          <button type="button" className="btn btn--primary btn--sm" onClick={share}><Icon name="send" size="sm" /> {t('ref.share')}</button>
        </div>
      </div>

      <div className="ref-cols">
        <div>
          <p className="dash-label">{t('ref.invited', { n: bonus.invited.length })}</p>
          {bonus.invited.length ? (<>
            <ul className="ref-list">
              {invitedMore.rows.map((x) => (
                <li key={x.id}>
                  <span><b>{x.name}</b><small>{t('ref.joined', { date: day(x.at) })}</small></span>
                  <span className={`pill ${x.rewarded ? 'pill--accent' : 'pill--muted'}`}>{x.rewarded ? t('ref.st.rewarded', { amount }) : t('ref.st.waiting')}</span>
                </li>
              ))}
            </ul>
          <ShowMore more={invitedMore} className="link-btn ref-more" /></>) : <p className="muted ref-empty">{t('ref.invitedNone')}</p>}
        </div>
        <div>
          <p className="dash-label">{t('ref.history')}</p>
          {bonus.entries.length ? (<>
            <ul className="ref-list">
              {entriesMore.rows.map((e) => (
                <li key={e.id}>
                  <span><b>{t('ref.e.' + e.type, { name: e.name || '' })}</b><small>{day(e.at)}</small></span>
                  <b className={e.amount > 0 ? 'ref-plus' : 'ref-minus'}>{e.amount > 0 ? '+' : '−'}{f.money2(Math.abs(e.amount))}</b>
                </li>
              ))}
            </ul>
          <ShowMore more={entriesMore} className="link-btn ref-more" /></>) : <p className="muted ref-empty">{t('ref.historyNone')}</p>}
          <p className="muted ref-note-small"><Icon name="sparkles" size="xs" /> {t('ref.howSpent')}</p>
        </div>
      </div>
      </div>}
    </div>
  );
}
