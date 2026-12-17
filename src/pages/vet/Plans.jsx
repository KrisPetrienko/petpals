/* Vet clinic — monthly plans owners sign online (their "Call the vet" button then calls this clinic),
   the signed contracts, and partner pet insurance sold through the clinic's profile. */
import { useState } from 'react';
import Icon from '../../components/Icon.jsx';
import Modal from '../../components/Modal.jsx';
import { useDash, useFmt } from '../dashboard/shared.jsx';
import { INS_BONUS, INS_TIERS, PLAN_ITEMS, clinicOf, itemName, planName, saveClinic, useVet } from '../../lib/vet.js';

export default function Plans() {
  const d = useDash();
  const f = useFmt();
  const { t } = f;
  const id = d.me.id;
  const v = useVet();
  const clinic = clinicOf(id);
  const [editing, setEditing] = useState(null); // plan id | 'new'
  const [tab, setTab] = useState('active');
  const contracts = v.contracts.filter((k) => k.clinicId === id);
  const shown = contracts.filter((k) => k.status === (tab === 'active' ? 'active' : 'cancelled'));
  const subs = (pid) => contracts.filter((k) => k.status === 'active' && k.planId === pid);
  const monthStart = new Date(); monthStart.setDate(1); monthStart.setHours(0, 0, 0, 0);
  const policiesMonth = v.policies.filter((p) => p.clinicId === id && p.at >= monthStart.getTime()).length;
  const setIns = (patch) => { saveClinic(id, { insurance: { ...clinic.insurance, ...patch } }); d.toast(t('vet.saved')); };

  function savePlan(p) {
    const plans = editing === 'new' ? [...clinic.plans, p] : clinic.plans.map((x) => (x.id === p.id ? p : x));
    saveClinic(id, { plans }); setEditing(null); d.toast(t('vet.p.saved'));
  }
  function removePlan(pid) { saveClinic(id, { plans: clinic.plans.filter((x) => x.id !== pid) }); setEditing(null); d.toast(t('vet.p.removed')); }

  return (
    <section className="dash-view vt">
      <div className="dash-head">
        <div><h1 className="dash-h1">{t('vet.p.title')}</h1><p className="muted">{t('vet.p.lead')}</p></div>
        <button type="button" className="btn btn--primary" onClick={() => setEditing('new')}><Icon name="plus" size="sm" /> {t('vet.p.new')}</button>
      </div>

      <div className="vt-plans">
        {clinic.plans.map((p) => {
          const s = subs(p.id);
          return (
            <div key={p.id} className={`card card--line vt-plan${p.top ? ' is-top' : ''}${p.on ? '' : ' is-off'}`}>
              <div className="vt-row vt-row--between"><b>{planName(t, p)}</b>{!p.on ? <span className="pill pill--muted">{t('vet.p.hidden')}</span> : p.top && <span className="pill pill--accent">{t('vet.p.popular')}</span>}</div>
              <span className="vt-plan__pr">{f.money(p.price)} <small>{t('vet.p.perMonth')}</small></span>
              <ul>{p.items.map((x, i) => <li key={i}><Icon name="check" size="xs" />{itemName(t, x)}</li>)}</ul>
              <div className="vt-plan__subs">
                <span className="vt-faces">{s.slice(0, 3).map((k) => <img key={k.id} src={k.pet?.img || k.owner?.img} alt="" />)}</span>
                {t('vet.p.subs', { n: s.length })}
                <button type="button" className="btn btn--soft btn--xs" onClick={() => setEditing(p.id)}>{t('vet.p.edit')}</button>
              </div>
            </div>
          );
        })}
      </div>

      <div className="card card--line vt-stack">
        <div className="vt-row vt-row--between">
          <h3>{t('vet.p.signed')}</h3>
          <span className="vt-row">
            {['active', 'cancelled'].map((k) => <button key={k} type="button" className="chip chip--sm" aria-pressed={tab === k} onClick={() => setTab(k)}>
              {t('vet.p.tab.' + k)} {contracts.filter((x) => x.status === k).length}</button>)}
          </span>
        </div>
        {shown.length ? (
          <div className="vt-table"><table>
            <thead><tr><th>{t('vet.p.th.pet')}</th><th>{t('vet.p.th.plan')}</th><th>{t('vet.p.th.since')}</th><th>{t('vet.p.th.pay')}</th><th /></tr></thead>
            <tbody>{shown.map((k) => (
              <tr key={k.id}>
                <td><span className="vt-pet">{k.pet?.img && <img src={k.pet.img} alt="" />}<span><b>{k.pet?.name}</b><small>{k.owner?.name}</small></span></span></td>
                <td>{k.plan.name || t('vet.plan.' + k.plan.key)} · {f.money(k.plan.price)}</td>
                <td>{f.longDate(new Date(k.since).toISOString().slice(0, 10))}</td>
                <td>{k.status !== 'active' ? <span className="pill pill--muted">{t('vet.p.cancelled')}</span> : k.paid ? <span className="pill pill--accent">{t('vet.p.paid')}</span> : <span className="pill pill--red">{t('vet.p.failed')}</span>}</td>
                <td>{k.status === 'active' && !k.paid && <button type="button" className="btn btn--line btn--xs" onClick={() => d.toast(t('vet.p.reminded', { name: k.owner?.name || '' }))}>{t('vet.p.remind')}</button>}</td>
              </tr>
            ))}</tbody>
          </table></div>
        ) : <p className="muted">{t('vet.p.none')}</p>}
      </div>

      <div className="card card--line vt-stack">
        <div className="vt-ins">
          <span className="vt-ins__logo"><Icon name="shield-plus" /></span>
          <div><h3>{t('vet.i.title')}</h3><p className="muted">{t('vet.i.lead', { bonus: f.money(INS_BONUS) })}</p></div>
          <Switch on={clinic.insurance.on} onChange={(on) => setIns({ on })} label={t('vet.i.title')} />
        </div>
        <div className="vt-tiers">
          {INS_TIERS.map((x) => <div key={x.k}><b>{t('vet.i.t.' + x.k)}</b><strong>{t('vet.i.from', { amount: f.money(x.price) })}</strong><span>{t('vet.i.d.' + x.k, { cover: f.money(x.cover) })}</span></div>)}
        </div>
        <div className="vt-toggles">
          <div><span>{t('vet.i.direct')}<small>{t('vet.i.directD')}</small></span><Switch on={clinic.insurance.direct} onChange={(direct) => setIns({ direct })} label={t('vet.i.direct')} /></div>
          <div><span>{t('vet.i.after')}<small>{t('vet.i.afterD')}</small></span><Switch on={clinic.insurance.afterVisit} onChange={(afterVisit) => setIns({ afterVisit })} label={t('vet.i.after')} /></div>
          <div><span>{t('vet.i.bonus')}<small>{t('vet.i.bonusD', { n: policiesMonth })}</small></span><b>{f.money(INS_BONUS)} / {t('vet.i.policy')}</b></div>
        </div>
      </div>

      <PlanModal plan={editing === 'new' ? { id: 'p' + Date.now().toString(36), key: null, name: '', price: 20, on: true, items: [] } : clinic.plans.find((p) => p.id === editing) || null}
        isNew={editing === 'new'} onClose={() => setEditing(null)} onSave={savePlan} onRemove={removePlan} />
    </section>
  );
}

export function Switch({ on, onChange, label }) {
  return <button type="button" role="switch" aria-checked={on} aria-label={label} className={`vt-sw${on ? ' is-on' : ''}`} onClick={() => onChange(!on)} />;
}

function PlanModal({ plan, isNew, onClose, onSave, onRemove }) {
  const f = useFmt();
  const { t } = f;
  const [p, setP] = useState(null);
  const [item, setItem] = useState('');
  if (plan && (!p || p.id !== plan.id)) setP({ ...plan, name: planName(t, plan), items: plan.items.map((x) => itemName(t, x)) });
  if (!plan && p) setP(null);
  const valid = p && p.name.trim() && Number(p.price) > 0 && p.items.length;
  // standard items stay keys (translated for every language) unless the clinic changed their text
  const keep = (txt) => PLAN_ITEMS.find((k) => itemName(t, k) === txt) || txt;
  return (
    <Modal open={!!plan} onClose={onClose} labelledBy="vtPlanT">
      {p && <>
        <div className="dash-modal__head"><h2 id="vtPlanT">{t(isNew ? 'vet.p.new' : 'vet.p.edit')}</h2>
          <button type="button" className="icon-btn icon-btn--plain" data-close aria-label={t('dash.close')}><Icon name="x" /></button></div>
        <div className="dash-modal__body vt-stack">
          <label className="vt-field"><span>{t('vet.p.name')}</span><input className="vt-inp" value={p.name} onChange={(e) => setP({ ...p, name: e.target.value })} /></label>
          <label className="vt-field"><span>{t('vet.p.price')}</span><input className="vt-inp" inputMode="decimal" value={p.price} onChange={(e) => setP({ ...p, price: e.target.value.replace(/[^\d.,]/g, '').replace(',', '.') })} /></label>
          <div className="vt-field"><span>{t('vet.p.items')}</span>
            <div className="vt-items">{p.items.map((x, i) => <span key={i} className="pill pill--muted">{x}<button type="button" aria-label={t('vet.e.remove')} onClick={() => setP({ ...p, items: p.items.filter((_, k) => k !== i) })}><Icon name="x" size="xs" /></button></span>)}</div>
            <div className="vt-own"><input value={item} onChange={(e) => setItem(e.target.value)} placeholder={t('vet.p.itemPh')} onKeyDown={(e) => { if (e.key === 'Enter' && item.trim()) { setP({ ...p, items: [...p.items, item.trim()] }); setItem(''); } }} />
              <button type="button" className="btn btn--soft btn--xs" disabled={!item.trim()} onClick={() => { setP({ ...p, items: [...p.items, item.trim()] }); setItem(''); }}><Icon name="plus" size="xs" /> {t('vet.e.add')}</button></div>
          </div>
          <div className="vt-toggles"><div><span>{t('vet.p.show')}<small>{t('vet.p.showD')}</small></span><Switch on={p.on} onChange={(on) => setP({ ...p, on })} label={t('vet.p.show')} /></div>
            <div><span>{t('vet.p.top')}</span><Switch on={!!p.top} onChange={(top) => setP({ ...p, top })} label={t('vet.p.top')} /></div></div>
        </div>
        <div className="dash-modal__foot">
          {!isNew && <button type="button" className="btn btn--line btn--sm" onClick={() => onRemove(p.id)}><Icon name="trash-2" size="sm" /> {t('vet.p.remove')}</button>}
          <button type="button" className="btn btn--primary btn--sm" disabled={!valid} onClick={() => {
            const std = plan.key && p.name.trim() === planName(t, { key: plan.key });
            onSave({ ...plan, ...p, name: std ? '' : p.name.trim(), price: Number(p.price), items: p.items.map(keep) });
          }}><Icon name="check" size="sm" /> {t('vet.save')}</button>
        </div>
      </>}
    </Modal>
  );
}

/* Partner pet insurance sold through the clinic's profile (bonus per policy) — on the clinic profile while contracts are off */
export function InsuranceCard() {
  const d = useDash();
  const f = useFmt();
  const { t } = f;
  const id = d.me.id;
  const v = useVet();
  const clinic = clinicOf(id);
  const monthStart = new Date(); monthStart.setDate(1); monthStart.setHours(0, 0, 0, 0);
  const policiesMonth = v.policies.filter((p) => p.clinicId === id && p.at >= monthStart.getTime()).length;
  const setIns = (patch) => { saveClinic(id, { insurance: { ...clinicOf(id).insurance, ...patch } }); d.toast(t('vet.saved')); };
  return (
    <div className="card card--line vt-stack">
      <div className="vt-ins">
        <span className="vt-ins__logo"><Icon name="shield-plus" /></span>
        <div><h3>{t('vet.i.title')}</h3><p className="muted">{t('vet.i.lead', { bonus: f.money(INS_BONUS) })}</p></div>
        <Switch on={clinic.insurance.on} onChange={(on) => setIns({ on })} label={t('vet.i.title')} />
      </div>
      <div className="vt-tiers">
        {INS_TIERS.map((x) => <div key={x.k}><b>{t('vet.i.t.' + x.k)}</b><strong>{t('vet.i.from', { amount: f.money(x.price) })}</strong><span>{t('vet.i.d.' + x.k, { cover: f.money(x.cover) })}</span></div>)}
      </div>
      <div className="vt-toggles">
        <div><span>{t('vet.i.direct')}<small>{t('vet.i.directD')}</small></span><Switch on={clinic.insurance.direct} onChange={(direct) => setIns({ direct })} label={t('vet.i.direct')} /></div>
        <div><span>{t('vet.i.after')}<small>{t('vet.i.afterD')}</small></span><Switch on={clinic.insurance.afterVisit} onChange={(afterVisit) => setIns({ afterVisit })} label={t('vet.i.after')} /></div>
        <div><span>{t('vet.i.bonus')}<small>{t('vet.i.bonusD', { n: policiesMonth })}</small></span><b>{f.money(INS_BONUS)} / {t('vet.i.policy')}</b></div>
      </div>
    </div>
  );
}
