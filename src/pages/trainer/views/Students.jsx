/* Students, one page in three folding blocks: Groups (group courses booked as a set, as cards), Tracks (every running course
   is a track from start to finish with the dogs standing on the session they reached; more than two on one step fold into a
   stack that opens a row below) and All students (one table with search, filters and the archive).
   A dog opens in a side panel: its courses (each with its own progress), skills, goals, homework, payments and history. */
import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import Icon from '../../../components/Icon.jsx';
import { phoneHit, readImages, ymd } from '../../../lib/utils.js';
import { useDash, useFmt } from '../../dashboard/shared.jsx';
import { capFirst, hhmm, ownerOf } from '../../provider/shared.jsx';
import { weekRange } from '../../provider/WeekGrid.jsx';
import { ArchiveItem, ArchivedBanner, MoreMenu } from '../../groomer/shared.jsx';
import { PLAN, PayMethods, SkillDots, activeCourses, courseDone, courseFor, courseTotal, coursesOf, dueOf, dueOfStudent, focusOf, groupOfStudent, paidOf, skillLabel } from '../shared.jsx';

const pct = (a, b) => (b > 0 ? Math.min(100, Math.round((a / b) * 100)) : 0);
const FOLD_KEY = 'petpals:tr-stu-fold';
const HIST_N = 3; // sessions shown in a dog's history before «Показать ещё»
const MAXP = 2; // dogs shown one by one on a step (two fit a step even on a phone); more fold into a stack

/* One page, top to bottom: groups (what runs as a set) → tracks (who is on which step) → every student (search, filters, archive).
   Each block folds by its title; what is folded is remembered. */
export default function Students() {
  const f = useFmt();
  const d = useDash();
  const { t } = f;
  const [q, setQ] = useState('');
  const [tab, setTab] = useState('all'); // all · active (a course running) · done (every course finished) · archive
  const [fold, setFold] = useState(() => { try { return JSON.parse(localStorage.getItem(FOLD_KEY)) || {}; } catch { return {}; } });
  const toggle = (k) => setFold((x) => { const v = { ...x, [k]: !x[k] }; try { localStorage.setItem(FOLD_KEY, JSON.stringify(v)); } catch { /* private mode */ } return v; });
  const groupOf = (s) => groupOfStudent(d, s);
  // the open card: picked here, or elsewhere (a new dog, Today's homework, a session) — the side panel shows it
  const sel = d.students[d.selStudent] && !d.students[d.selStudent].deletedAt ? d.students[d.selStudent] : null;
  useEffect(() => {
    if (!sel) return;
    const g = groupOf(sel);
    setTab((x) => (g === 'archive' ? 'archive' : x === 'archive' || (x !== 'all' && x !== g) ? 'all' : x));
  }, [d.selStudent, sel && groupOf(sel)]); // eslint-disable-line react-hooks/exhaustive-deps
  const all = Object.entries(d.students).filter(([, s]) => !s.deletedAt);
  const n = (g) => all.filter(([, s]) => (g === 'all' ? groupOf(s) !== 'archive' : groupOf(s) === g)).length;
  const entries = all
    .filter(([, s]) => (tab === 'all' ? groupOf(s) !== 'archive' : groupOf(s) === tab))
    .filter(([, s]) => [s.pet, s.breed, ownerOf(s.owner).name, ...coursesOf(s).map((c) => d.progName(c.program))].join(' ').toLowerCase().includes(q.trim().toLowerCase()) || phoneHit(s.phone, q))
    .sort((a, b) => a[1].pet.localeCompare(b[1].pet));
  const pick = (id) => d.setSelStudent(id);
  const selId = sel ? d.selStudent : null;
  const FILTERS = [['all', 'tr.stu.f.all'], ['active', 'tr.done.tab.active'], ['done', 'tr.done.tab.done']];
  const arc = tab === 'archive';
  // tracks show every dog still with me, whatever the list below is filtered to
  const live = all.filter(([, s]) => groupOf(s) !== 'archive').sort((a, b) => a[1].pet.localeCompare(b[1].pet));
  const nCourses = new Set(live.flatMap(([, s]) => activeCourses(d, s).map((c) => c.program))).size;
  const nGroups = new Set(d.sessions.filter((x) => x.groupId).map((x) => x.groupId)).size;
  const firstGroup = Object.keys(d.programs).find((k) => d.programs[k].on && d.programs[k].kind === 'group');
  const newGroup = firstGroup ? () => d.openSession({ preset: { program: firstGroup, groupOnly: true } }) : null;
  const head = (k, title, count, children) => (
    <div className="trs-sec__h">
      <button type="button" className="trs-sec__t" aria-expanded={!fold[k]} title={t(fold[k] ? 'tr.stu.unfold' : 'tr.stu.fold')} onClick={() => toggle(k)}>
        <Icon name="chevron-down" size="sm" /> <h2>{title}</h2> <span className="trs-sec__n">{count}</span>
      </button>
      {children}
    </div>
  );

  return (
    <section className="dash-view">
      <div className="dash-head">
        <div><h1 className="dash-h1">{t('tr.nav.students')}</h1><p className="dash-lead">{t('tr.stu.lead')}</p></div>
        <button type="button" className="btn btn--primary btn--lg" onClick={() => d.openStudent()}><Icon name="plus" size="sm" /> {t('tr.sm.add')}</button>
      </div>

      {!arc && (nGroups > 0 || newGroup) && (
        <section className={`trs-sec${fold.groups ? ' is-folded' : ''}`}>
          {head('groups', t('tr.stu.view.groups'), nGroups, newGroup && fold.groups && <button type="button" className="btn btn--line btn--sm trs-sec__act" onClick={newGroup}><Icon name="plus" size="xs" /> {t('tr.grp.new')}</button>)}
          <Fold open={!fold.groups}><Groups onPick={pick} onNew={newGroup} /></Fold>
        </section>
      )}

      {!arc && live.length > 0 && (
        <section className={`trs-sec${fold.lanes ? ' is-folded' : ''}`}>
          {head('lanes', t('tr.stu.view.lanes'), nCourses)}
          <Fold open={!fold.lanes}><Lanes entries={live} selId={selId} onPick={pick} /></Fold>
        </section>
      )}

      <section className={`trs-sec${fold.list && !arc ? ' is-folded' : ''}`}>
        {head('list', arc ? t('arc.tab') : t('tr.stu.sec.all'), arc ? n('archive') : n('all'), (
            <div className="trs-bar">
              <div className="field field--pill trs-search"><Icon name="search" size="sm" /><div className="field__body">
                <input type="search" placeholder={t('tr.stu.search')} aria-label={t('tr.stu.search')} value={q} onChange={(e) => setQ(e.target.value)} />
              </div></div>
              {arc ? (
                <button type="button" className="chip chip--sm" aria-pressed="true" onClick={() => setTab('all')}><Icon name="chevron-left" size="xs" /> <Icon name="archive" size="xs" /> {t('arc.tab')} <span className="tr-filters__n">{n('archive')}</span></button>
              ) : (
                <div className="tr-filters" role="group" aria-label={t('tr.nav.students')}>
                  {FILTERS.map(([k, label]) => (
                    <button key={k} type="button" className="chip chip--sm" aria-pressed={tab === k} onClick={() => setTab(k)}>
                      {k === 'done' && <Icon name="graduation-cap" size="xs" />} {t(label)} <span className="tr-filters__n">{n(k)}</span>
                    </button>
                  ))}
                </div>
              )}
            </div>
        ))}
        <Fold open={!fold.list || arc}>
            <StudentTable entries={entries} selId={selId} onPick={pick} />
            {!entries.length && <p className="pro-empty">{tab === 'done' && !q ? t('tr.done.empty') : arc && !q ? t('arc.empty') : t('tr.stu.empty')}</p>}
            {!arc && (
              <button type="button" className="tr-arc-link trs-arc" onClick={() => setTab('archive')}>
                <Icon name="archive" size="sm" /> <span>{t('arc.tab')}</span> <span className="muted">{n('archive')}</span> <Icon name="chevron-right" size="sm" />
              </button>
            )}
        </Fold>
      </section>
      {sel && <StudentDrawer id={d.selStudent} onClose={() => d.setSelStudent(null)} />}
    </section>
  );
}

/* A block's body that folds smoothly (height + fade); folded content stays in the page but can't be reached by Tab */
function Fold({ open, children }) {
  return (
    <div className={`trs-fold${open ? ' is-open' : ''}`} aria-hidden={!open} inert={open ? undefined : ''}>
      <div className="trs-fold__in">{children}</div>
    </div>
  );
}

/* The card in a side panel (a portal, above the sticky header; dialogs opened from it go on top) */
function StudentDrawer({ id, onClose }) {
  const { t } = useFmt();
  useEffect(() => {
    // Escape closes the panel, unless a dialog opened from it is on top (that one closes first)
    const onKey = (e) => { if (e.key === 'Escape' && !document.querySelector('.dash-modal.is-open')) onClose(); };
    document.addEventListener('keydown', onKey);
    const was = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => { document.removeEventListener('keydown', onKey); document.body.style.overflow = was; };
  }, [onClose]);
  return createPortal(
    <>
      <div className="rqa-shade" onClick={onClose} />
      <aside className="rqa-drawer trs-drawer" role="dialog" aria-modal="true" aria-label={t('tr.nav.students')}>
        <button type="button" className="trs-drawer__x" aria-label={t('dash.close')} onClick={onClose}><Icon name="x" size="sm" /></button>
        <div className="trs-drawer__body"><StudentCard key={id} id={id} /></div>
      </aside>
    </>, document.body);
}

/* Tracks: one per running course (my courses in their order, individual requests last). A dog with two courses stands on two tracks. */
function Lanes({ entries, selId, onPick }) {
  const f = useFmt();
  const d = useDash();
  const { t } = f;
  const [pop, setPop] = useState(null); // `${program}|${step}`: the stack spread out below its track
  const [enrol, setEnrol] = useState(null); // the course whose «Записать собаку» list is open
  const lanes = {};
  const idle = [];
  entries.forEach(([id, s]) => {
    const act = activeCourses(d, s);
    if (!act.length) idle.push([id, s]);
    act.forEach((c) => { (lanes[c.program] = lanes[c.program] || []).push({ id, s, c }); });
  });
  const order = [...Object.keys(d.programs).filter((k) => k !== PLAN), PLAN].filter((k) => lanes[k]);
  Object.keys(lanes).forEach((k) => { if (!order.includes(k)) order.push(k); });
  const now = new Date();

  return (
    <div className="trs-lanes">
      {order.map((pid) => {
        const list = lanes[pid];
        const p = d.programs[pid];
        const isPlan = pid === PLAN;
        const total = Math.max(1, ...list.map(({ c }) => courseTotal(d, c)));
        const at = (i) => list.filter(({ c }) => Math.min(c.done || 0, total) === i);
        const reached = Math.max(...list.map(({ c }) => c.done || 0));
        const owed = list.reduce((x, { c }) => x + dueOf(c), 0);
        const next = !isPlan && p?.kind === 'group' ? d.sessions.filter((x) => x.program === pid && x.status === 'booked' && x.start > now).sort((a, b) => a.start - b.start)[0] : null;
        const opened = pop?.startsWith(pid + '|') ? Number(pop.split('|')[1]) : -1;
        const kind = isPlan ? 'plan' : p?.kind === 'group' ? 'group' : 'private';
        // a group course: dogs join a group — no group with a free place → nothing to enrol into
        let noSeat = null;
        if (kind === 'group') {
          const by = {};
          d.sessions.filter((x) => x.groupId && x.program === pid && x.status === 'booked').forEach((x) => { if (!by[x.groupId] || x.start < by[x.groupId].start) by[x.groupId] = x; });
          const firsts = Object.values(by);
          const cap = Math.max(1, Number(p.capacity) || 1);
          if (!firsts.length) noSeat = 'tr.sm.noGroups';
          else if (!firsts.some((x) => x.students.length < cap)) noSeat = 'tr.sm.noSeats';
        }
        return (
          <section key={pid} className="card card--line trs-lane">
            <div className="trs-lane__h">
              <h2 className="trs-lane__name">{isPlan ? t('tr.plan.title') : d.progName(pid)}</h2>
              <span className={`trs-kind trs-kind--${kind}`}><Icon name={kind === 'group' ? 'users' : kind === 'plan' ? 'target' : 'user'} size="xs" /> {t('tr.lane.' + kind)}</span>
              {!isPlan && p && <span className="muted trs-lane__meta">{t('tr.lane.meta', { n: p.sessions, min: p.min || 60, price: f.money(p.price || 0) })}</span>}
              {next && <button type="button" className="pill pill--accent" onClick={() => d.openSession({ id: next.id })}><Icon name="calendar-clock" size="xs" /> {f.shortDate(ymd(next.start))} {hhmm(next.start)}{p.capacity > 1 ? ' · ' + t('tr.lane.seats', { n: list.length, cap: p.capacity }) : ''}</button>}
              {owed > 0 && <span className="pill pill--amber">{t('tr.lane.waiting', { amount: f.money(owed) })}</span>}
              <span className="trs-lane__add" title={noSeat ? t(noSeat) : undefined}><button type="button" className="btn btn--line btn--sm" disabled={!!noSeat} aria-expanded={enrol === pid} onClick={() => setEnrol(enrol === pid ? null : pid)}><Icon name="plus" size="xs" /> {t('tr.lane.add')}</button></span>
            </div>
            {enrol === pid && !noSeat && <EnrolPick pid={pid} onDone={() => setEnrol(null)} />}
            <div className="trs-track-wrap">
              <ol className="trs-track" style={{ '--n': total + 1 }}>
                {Array.from({ length: total + 1 }, (_, i) => {
                  const here = at(i);
                  const key = pid + '|' + i;
                  return (
                    <li key={i} className={`trs-stop${opened === i ? ' is-open' : ''}`}>
                      <div className="trs-pins">
                        {here.length > MAXP ? (
                          <button type="button" className="trs-stack" aria-expanded={opened === i} onClick={() => setPop(pop === key ? null : key)}>
                            <span className="trs-faces">{here.slice(0, 4).map(({ id, s }) => <img key={id} src={s.img} alt="" />)}</span>
                            <span className="trs-stack__n">{t('tr.pr.dogsN', { n: here.length })} <Icon name="chevron-down" size="xs" /></span>
                            {here.some(({ c }) => dueOf(c) > 0) && <em className="trs-owe">{t('tr.lane.owe', { n: here.filter(({ c }) => dueOf(c) > 0).length })}</em>}
                          </button>
                        ) : here.map(({ id, s, c }) => (
                          <button key={id} type="button" className={`trs-pin${selId === id ? ' is-sel' : ''}`} title={`${s.pet} · ${t('tr.stu.progress', { done: c.done || 0, total: courseTotal(d, c) })}`} onClick={() => onPick(id)}>
                            <img src={s.img} alt="" /><span>{s.pet}</span>
                            {dueOf(c) > 0 && <em className="trs-owe">{f.money(dueOf(c))}</em>}
                          </button>
                        ))}
                      </div>
                      <span className={`trs-dot${here.length ? ' is-on' : ''}${i <= reached ? ' is-past' : ''}`} aria-label={i === 0 ? t('tr.lane.start') : String(i)}>
                        {i === 0 ? <Icon name="play" size="xs" /> : i === total ? <Icon name="flag" size="xs" /> : i}
                      </span>
                      <small>{i === 0 ? t('tr.lane.start') : i === total ? t('tr.lane.finish') : ''}</small>
                    </li>
                  );
                })}
              </ol>
            </div>
            {opened >= 0 && (
              <div className="trs-popup">
                <div className="trs-popup__h">
                  <b>{opened === 0 ? t('tr.lane.atStart') : t('tr.lane.passed', { n: opened })}</b>
                  <span className="muted">{t('tr.pr.dogsN', { n: at(opened).length })}</span>
                  <button type="button" className="trs-popup__x" aria-label={t('dash.close')} onClick={() => setPop(null)}><Icon name="x" size="sm" /></button>
                </div>
                <div className="trs-popup__list">
                  {at(opened).map(({ id, s, c }) => (
                    <button key={id} type="button" className={`trs-dog${selId === id ? ' is-sel' : ''}`} onClick={() => onPick(id)}>
                      <img src={s.img} alt="" /><span><b>{s.pet}</b><small>{ownerOf(s.owner).name}</small></span>
                      {dueOf(c) > 0 && <span className="pill pill--amber">{f.money(dueOf(c))}</span>}
                    </button>
                  ))}
                </div>
              </div>
            )}
          </section>
        );
      })}
      {idle.length > 0 && (
        <section className="card card--line trs-lane trs-idle">
          <div className="trs-lane__h"><h2 className="trs-lane__name">{t('tr.lane.idle')}</h2><span className="muted trs-lane__meta">{t('tr.lane.idleHint')}</span></div>
          <div className="trs-popup__list">
            {idle.map(([id, s]) => (
              <button key={id} type="button" className={`trs-dog${selId === id ? ' is-sel' : ''}`} onClick={() => onPick(id)}>
                <img src={s.img} alt="" /><span><b>{s.pet}</b><small>{coursesOf(s).length ? t('tr.stu.allDone') : t('tr.stu.noCourse')}</small></span>
                {dueOfStudent(s) > 0 && <span className="pill pill--amber">{f.money(dueOfStudent(s))}</span>}
              </button>
            ))}
          </div>
        </section>
      )}
    </div>
  );
}

/* Every dog in one table: dog, owner, courses with progress, next session, money owed */
function StudentTable({ entries, selId, onPick }) {
  const f = useFmt();
  const d = useDash();
  const { t } = f;
  const now = new Date();
  const today = ymd(now);
  if (!entries.length) return null;
  return (
    <div className="card card--line trs-table" role="table" aria-label={t('tr.nav.students')}>
      <div className="trs-tr trs-tr--head" role="row">
        {['dog', 'owner', 'courses', 'next', 'pay'].map((k) => <span key={k} role="columnheader">{t('tr.list.' + k)}</span>)}<span />
      </div>
      {entries.map(([id, s]) => {
        const next = d.sessions.filter((x) => x.students.includes(id) && x.status === 'booked' && x.start > now).sort((a, b) => a.start - b.start)[0];
        const act = activeCourses(d, s);
        const due = dueOfStudent(s);
        return (
          <button key={id} type="button" role="row" className={`trs-tr${selId === id ? ' is-sel' : ''}`} onClick={() => onPick(id)}>
            <span className="trs-who" role="cell"><img src={s.img} alt="" /><span><b>{s.pet}</b><small>{s.breed || '—'}</small>{/* phones hide the owner column: the owner goes under the dog */}<small className="trs-own-m">{ownerOf(s.owner).name}</small></span></span>
            <span className="trs-who" role="cell"><span><b>{ownerOf(s.owner).name}</b><small>{s.phone || ''}</small></span></span>
            <span className="trs-crs" role="cell">
              {coursesOf(s).map((c) => {
                const fin = courseDone(d, c);
                return <span key={c.id} className={`trs-cc${fin ? ' is-done' : ''}`}><Icon name={c.program === PLAN ? 'target' : d.programs[c.program]?.kind === 'group' ? 'users' : 'user'} size="xs" />{c.program === PLAN ? t('tr.plan.title') : d.progName(c.program)}<b>{fin ? '✓' : `${c.done || 0}/${courseTotal(d, c)}`}</b></span>;
              })}
              {!coursesOf(s).length && <span className="muted">{t('tr.stu.noCourse')}</span>}
            </span>
            <span role="cell" className="trs-next">
              {next ? <span className={ymd(next.start) === today ? 'is-today' : ''}>{ymd(next.start) === today ? t('tr.list.today') : f.shortDate(ymd(next.start))}, {hhmm(next.start)}</span>
                : act.length && !s.archivedAt ? <span className="pill pill--amber">{t('tr.list.notBooked')}</span> : <span className="muted">—</span>}
            </span>
            <span role="cell" className="trs-pay">{due > 0 ? <span className="pill pill--amber">{f.money(due)}</span> : <span className="muted">—</span>}</span>
            <Icon name="chevron-right" size="sm" className="muted" />
          </button>
        );
      })}
    </div>
  );
}

function StudentCard({ id }) {
  const f = useFmt();
  const d = useDash();
  const { t } = f;
  const s = d.students[id];
  const owner = ownerOf(s.owner);
  const [goals, setGoals] = useState(s.goals);
  const [homework, setHomework] = useState(s.homework);
  useEffect(() => { setGoals(s.goals); setHomework(s.homework); }, [s.goals, s.homework]);
  const dirty = goals !== s.goals || homework !== s.homework;
  const upcoming = d.sessions.filter((x) => x.students.includes(id) && x.status === 'booked' && x.start > new Date()).sort((a, b) => a.start - b.start);
  const items = focusOf(s);
  const [own, setOwn] = useState('');
  // running ones first (in the order they started), then the finished ones, latest first
  const list = coursesOf(s).map((c, i) => ({ c, i }))
    .sort((a, b) => (courseDone(d, a.c) - courseDone(d, b.c)) || (courseDone(d, a.c) ? String(b.c.completedAt || '').localeCompare(String(a.c.completedAt || '')) : a.i - b.i))
    .map((x) => x.c);
  // an own command / habit: added to the list being worked on (the first one turns the standard 8 into a custom list)
  function addOwn() {
    const v = own.trim().replace(/\s+/g, ' ');
    if (!v) return;
    const k = 'c:' + v.charAt(0).toUpperCase() + v.slice(1);
    if (!items.includes(k)) d.updateStudent(id, { focus: [...items, k], skills: { ...s.skills, [k]: 0 } }, null);
    setOwn('');
  }
  const removeItem = (k) => d.updateStudent(id, { focus: items.filter((x) => x !== k) }, null);
  const nameOf = (program) => (program === PLAN ? t('tr.plan.title') : d.progName(program));
  // history: newest first, only the latest HIST_N until opened; course chips once there is more than one course in it
  const [histAll, setHistAll] = useState(false);
  const [histProg, setHistProg] = useState('');
  const histProgs = [...new Set(s.history.map((h) => h.program))];
  const histList = histProg ? s.history.filter((h) => h.program === histProg) : s.history;
  const histShown = histAll ? histList : histList.slice(0, HIST_N);

  return (
    <div className="card card--line pro-panel" style={{ display: 'flex', flexDirection: 'column', gap: '1.25rem', minWidth: 0 }}>
      {s.archivedAt && <ArchivedBanner t={t} pet={s.pet} date={f.shortDate(s.archivedAt)} onRestore={() => d.restoreStudent(id)} onDelete={() => d.deleteStudent(id)} />}
      <div className="gr-next__top">
        {/* a dog added by hand: the trainer sets its photo (a PetPals client's dog keeps the owner's photo) */}
        {d.isOffline(s.owner) ? (
          <label className="trs-photo" title={t(String(s.img).startsWith('data:image/svg') ? 'tr.sm.photo' : 'tr.sm.photoChange')}>
            <img src={s.img} alt="" />
            <span className="trs-photo__cam"><Icon name="camera" size="xs" /></span>
            <input type="file" accept="image/*" hidden aria-label={t('tr.sm.photoChange')}
              onChange={(e) => { readImages(e.target.files, 1, 600).then(([u]) => u && d.updateStudent(id, { img: u })); e.target.value = ''; }} />
          </label>
        ) : <img src={s.img} alt="" style={{ width: '5rem', height: '5rem' }} />}
        <div style={{ flex: 1, minWidth: 0 }}>
          <h2 className="dash-h2">{s.pet} 🐶</h2>
          <p className="muted" style={{ fontSize: '.85rem' }}>{[s.breed, s.age != null && s.age !== '' ? t('tr.stu.age', { n: f.num(s.age) }) : null].filter(Boolean).join(' · ') || '—'}</p>
          <p style={{ fontSize: '.85rem', marginTop: '.2rem' }}>{t('tr.stu.owner')}: <b>{owner.name}</b>{s.phone ? ` · ${s.phone}` : ''}</p>
        </div>
      </div>
      <div style={{ display: 'flex', gap: '.4rem', flexWrap: 'wrap' }}>
        {!s.archivedAt && <button type="button" className="btn btn--primary btn--sm" onClick={() => d.openSession({ preset: { student: id } })}><Icon name="calendar-plus" size="sm" /> {t('tr.stu.book')}</button>}
        {s.phone && <a className="btn btn--soft btn--sm" href={`tel:${s.phone.replace(/\s/g, '')}`}><Icon name="phone" size="sm" /> {t('tr.act.call')}</a>}
        {!d.isOffline(s.owner) && <button type="button" className="btn btn--soft btn--sm" onClick={() => d.messageOwner(s.owner, null)}><Icon name="message-circle" size="sm" /> {t('tr.act.message')}</button>}
        {!s.archivedAt && (
          <MoreMenu label={t('gr.act.more')}>
            <ArchiveItem t={t} pet={s.pet} upcoming={upcoming} fmtDate={(x) => f.shortDate(ymd(x.start))} toast={d.toast} onArchive={() => d.archiveStudent(id)} />
          </MoreMenu>
        )}
      </div>

      {/* Courses: every one the dog is on or has finished, each with its own count */}
      <div>
        <div className="dash-row" style={{ marginBottom: '.6rem' }}>
          <h3 className="dash-h2" style={{ fontSize: '1rem' }}>{t('tr.crs.title')} <span className="muted" style={{ fontWeight: 400, fontSize: '.85rem' }}>{list.length || ''}</span></h3>
          {!s.archivedAt && <button type="button" className="btn btn--soft btn--xs" onClick={() => d.openStudent({ student: id })}><Icon name="plus" size="xs" /> {t('tr.stu.enroll')}</button>}
        </div>
        {list.length ? (
          <div className="tr-courses">{list.map((c) => <CourseItem key={c.id} id={id} c={c} archived={!!s.archivedAt} />)}</div>
        ) : (
          <div className="tr-courses__empty">
            <p className="muted">{t('tr.crs.empty', { pet: s.pet })}</p>
            {!s.archivedAt && <button type="button" className="btn btn--line btn--xs" onClick={() => d.openStudent({ student: id })}><Icon name="graduation-cap" size="xs" /> {t('tr.stu.enroll')}</button>}
          </div>
        )}
        {upcoming.length > 0 && (
          <>
            <p className="dash-label" style={{ marginTop: '.9rem' }}>{t('tr.crs.upcoming')}</p>
            <div className="dash-tags">
              {upcoming.map((x) => (
                <button key={x.id} type="button" className="pill pill--accent" onClick={() => d.openSession({ id: x.id })}>
                  <Icon name="calendar-check" size="xs" /> {f.shortDate(ymd(x.start))} {hhmm(x.start)} · {nameOf(x.program)}
                </button>
              ))}
            </div>
          </>
        )}
      </div>

      {/* Skills */}
      <div>
        <h3 className="dash-h2" style={{ fontSize: '1rem', marginBottom: '.25rem' }}>{s.focus?.length ? t('tr.stu.request') : t('tr.stu.skills')}</h3>
        <p className="muted" style={{ fontSize: '.75rem', marginBottom: '.6rem' }}>{t('tr.stu.skillHint')}</p>
        <div className="tr-skills">
          {items.map((k) => (
            <div key={k}><span>{skillLabel(t, k)}</span>
              <span className="tr-skill__end">
                <SkillDots label={skillLabel(t, k)} value={s.skills[k] ?? 0} onChange={(v) => d.updateStudent(id, { skills: { ...s.skills, [k]: v } }, null)} />
                {s.focus?.length > 1 && <button type="button" className="tr-skill__x" aria-label={`${t('tr.stu.removeItem')}: ${skillLabel(t, k)}`} title={t('tr.stu.removeItem')} onClick={() => removeItem(k)}><Icon name="x" size="xs" /></button>}
              </span>
            </div>
          ))}
        </div>
        <div className="tr-own" style={{ marginTop: '.6rem' }}>
          <input value={own} placeholder={t('tr.sm.ownPh')} aria-label={t('tr.sm.ownPh')} onChange={(e) => setOwn(e.target.value)} maxLength={60}
            onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); addOwn(); } }} />
          <button type="button" className="btn btn--soft btn--xs" disabled={!own.trim()} onClick={addOwn}><Icon name="plus" size="xs" /> {t('tr.sm.addItem')}</button>
        </div>
      </div>

      {/* Goals + homework */}
      <form className="dash-form" style={{ padding: 0 }} onSubmit={(e) => { e.preventDefault(); d.updateStudent(id, { goals: goals.trim(), homework: homework.trim() }); }}>
        <div className="field field--top"><Icon name="heart" /><div className="field__body"><label htmlFor="stGoals">{t('tr.stu.goals')}</label>
          <textarea id="stGoals" rows="2" value={goals} onChange={(e) => setGoals(e.target.value)} /></div></div>
        <div className="field field--top"><Icon name="notebook-pen" /><div className="field__body"><label htmlFor="stHw">{t('tr.stu.homework')}</label>
          <textarea id="stHw" rows="2" placeholder={t('tr.rep.homeworkPh')} value={homework} onChange={(e) => setHomework(e.target.value)} /></div></div>
        <div className="dash-form__foot">
          <button type="button" className="btn btn--line btn--sm" disabled={!dirty} onClick={() => { setGoals(s.goals); setHomework(s.homework); }}>{t('dash.cancel')}</button>
          <button type="submit" className="btn btn--primary btn--sm" disabled={!dirty}><Icon name="check" size="sm" /> {t('tr.stu.save')}</button>
        </div>
      </form>

      {/* History: each session with the course it counted for — the latest few; the rest open on demand, filtered by course */}
      <div>
        <h3 className="dash-h2" style={{ fontSize: '1rem', marginBottom: '.6rem' }}>{t('tr.stu.history')} {s.history.length > 0 && <span className="muted" style={{ fontWeight: 400, fontSize: '.85rem' }}>{s.history.length}</span>}</h3>
        {histProgs.length > 1 && (
          <div className="tr-filters" role="group" aria-label={t('tr.stu.history')}>
            <button type="button" className="chip chip--sm" aria-pressed={!histProg} onClick={() => { setHistProg(''); setHistAll(false); }}>{t('tr.stu.f.all')} <span className="tr-filters__n">{s.history.length}</span></button>
            {histProgs.map((p) => (
              <button key={p} type="button" className="chip chip--sm" aria-pressed={histProg === p} onClick={() => { setHistProg(p); setHistAll(false); }}>
                {nameOf(p)} <span className="tr-filters__n">{s.history.filter((h) => h.program === p).length}</span>
              </button>
            ))}
          </div>
        )}
        <div className="gr-history">
          {histShown.map((h, i) => (
            <div key={i} className={`gr-history__item${h.missed ? ' is-missed' : ''}`} style={{ alignItems: 'flex-start' }}>
              <div style={{ flex: 1, minWidth: '12rem' }}>
                <b style={{ fontSize: '.9rem' }}>{f.longDate(h.date)} · {nameOf(h.program)}</b>
                {h.topic && <p className="pro-meta"><span>🎯 {h.topic}</span></p>}
                {h.report && <p className={h.missed ? 'tr-miss-line' : undefined} style={{ fontSize: '.82rem', marginTop: '.25rem' }}>{h.missed && <Icon name="alert-circle" size="xs" />} {h.report}</p>}
                {h.homework && <p className="muted" style={{ fontSize: '.78rem', marginTop: '.2rem' }}>📝 {h.homework}</p>}
              </div>
            </div>
          ))}
          {!s.history.length && <p className="pro-empty">{t('tr.stu.noHistory')}</p>}
        </div>
        {histList.length > HIST_N && (
          <button type="button" className="btn btn--line btn--sm" style={{ marginTop: '.6rem' }} aria-expanded={histAll} onClick={() => setHistAll((x) => !x)}>
            <Icon name={histAll ? 'chevron-up' : 'chevron-down'} size="xs" /> {histAll ? t('tr.stu.histLess') : t('tr.stu.histMore', { n: histList.length - HIST_N })}
          </button>
        )}
      </div>
    </div>
  );
}

/* One course of the dog: name, status, progress, the next session booked for it, its actions;
   an individual request also has its package (sessions, price) and the payments */
function CourseItem({ id, c, archived }) {
  const f = useFmt();
  const d = useDash();
  const { t } = f;
  const total = courseTotal(d, c);
  const finished = courseDone(d, c);
  const plan = c.plan;
  const name = c.program === PLAN ? t('tr.plan.title') : d.progName(c.program);
  const next = d.sessions.filter((x) => x.students.includes(id) && x.status === 'booked' && x.start > new Date()
    && (x.courses && id in x.courses ? x.courses[id] === c.id : x.program === c.program && !finished)).sort((a, b) => a.start - b.start)[0];
  const used = c.done > 0 || d.sessions.some((x) => x.courses?.[id] === c.id && x.status === 'done') || d.students[id].history.some((h) => h.courseId === c.id);
  const paid = paidOf(c);
  const due = dueOf(c);
  const full = plan ? Math.round((plan.price || 0) * plan.sessions * 100) / 100 : 0;
  const [payOpen, setPayOpen] = useState(false);
  const [payAmt, setPayAmt] = useState('');
  const [payM, setPayM] = useState('cash');
  const setPlan = (n) => d.extendPlan(id, c.id, n);
  function savePay() { if (d.recordPayment(id, c.id, { amount: payAmt, method: payM })) { setPayOpen(false); setPayAmt(''); } }

  return (
    <div className={`tr-course${finished ? ' is-done' : ''}`}>
      <div className="tr-course__head">
        <span className="tr-course__ic"><Icon name={finished ? 'graduation-cap' : c.program === PLAN ? 'target' : d.programs[c.program]?.kind === 'group' ? 'users' : 'user'} size="sm" /></span>
        <b className="tr-course__name">{name}</b>
        {finished
          ? <span className="pill pill--muted">{c.completedAt ? t(c.early ? 'tr.crs.earlyOn' : 'tr.crs.doneOn', { date: f.shortDate(c.completedAt) }) : t('tr.done.pill')}</span>
          : <span className="pill pill--accent">{t('tr.crs.on')}</span>}
        {!archived && (!finished || plan) && (
          <MoreMenu label={t('gr.act.more')}>
            {!finished && <button type="button" role="menuitem" className="gr-more__item" onClick={() => d.finishCourse(id, c.id)}><Icon name="flag" size="xs" /> {t('tr.crs.finish')}</button>}
            {plan && finished && <button type="button" role="menuitem" className="gr-more__item" onClick={() => setPlan(plan.sessions + Math.min(plan.sessions, 5))}><Icon name="plus" size="xs" /> {t('tr.done.extend', { n: Math.min(plan.sessions, 5) })}</button>}
            {!used && <button type="button" role="menuitem" className="gr-more__item gr-more__item--danger" onClick={() => d.removeCourse(id, c.id)}><Icon name="trash-2" size="xs" /> {t('tr.crs.remove')}</button>}
          </MoreMenu>
        )}
      </div>
      {total > 0 && (
        <div className="tr-course__bar">
          <div className="tr-progress"><span style={{ width: `${pct(c.done || 0, total)}%` }} /></div>
          <span className="muted">{t('tr.stu.progress', { done: c.done || 0, total })}</span>
        </div>
      )}
      {!finished && (
        <div className="tr-course__foot">
          <span className="muted">{next ? <><Icon name="calendar-check" size="xs" /> {t('tr.crs.next', { when: `${f.shortDate(ymd(next.start))} ${hhmm(next.start)}` })}</> : t('tr.crs.noNext')}</span>
          {!archived && <button type="button" className="btn btn--line btn--xs" onClick={() => d.openSession({ preset: { student: id, program: c.program, course: c.id } })}><Icon name="calendar-plus" size="xs" /> {t('tr.crs.book')}</button>}
        </div>
      )}
      {plan && (
        <div className="tr-course__plan">
          <div className="tr-plan-info" style={{ marginTop: 0 }}>
            <span className="muted">{t('tr.plan.meta', { min: plan.min || 60, price: f.money(plan.price || 0) })}</span>
            {!finished && !archived && (
              <span className="tr-plan-info__n">
                {t('tr.plan.sessions')}
                <span className="tr-stepper tr-stepper--sm">
                  <button type="button" aria-label="−" disabled={plan.sessions <= Math.max(1, c.done || 0)} onClick={() => setPlan(plan.sessions - 1)}><Icon name="minus" size="xs" /></button>
                  <b>{plan.sessions}</b>
                  <button type="button" aria-label="+" disabled={plan.sessions >= 50} onClick={() => setPlan(plan.sessions + 1)}><Icon name="plus" size="xs" /></button>
                </span>
              </span>
            )}
            <span className="pill pill--muted">{t(plan.pay === 'package' ? 'tr.pay.package' : 'tr.pay.session')}</span>
          </div>
          {/* Payment: a client without a PetPals account pays me directly */}
          <div className="tr-pay">
            <div className="dash-row">
              <b>{t('tr.pay.title')}</b>
              {due > 0 ? <span className="pill pill--amber">{t('tr.pay.due', { amount: f.money(due) })}</span>
                : paid >= full && full > 0 ? <span className="pill pill--accent"><Icon name="check" size="xs" /> {t('tr.pay.ok')}</span> : null}
            </div>
            <p className="muted" style={{ fontSize: '.82rem', marginTop: '.25rem' }}>{t('tr.pay.paid', { paid: f.money(paid), total: f.money(full) })}</p>
            <div className="tr-progress" style={{ marginTop: '.4rem' }}><span style={{ width: `${full ? pct(paid, full) : 0}%` }} /></div>
            {(c.payments || []).length > 0 && (
              <ul className="tr-pay__list">
                {c.payments.map((p, i) => <li key={i}><span className="muted">{f.shortDate(p.date)}</span> {t('tr.pm.' + p.method)} <b>+{f.money(p.amount)}</b></li>)}
              </ul>
            )}
            {archived ? null : payOpen ? (
              <div className="tr-pay__form">
                <div className="field" style={{ maxWidth: '9rem' }}><Icon name="wallet" /><div className="field__body"><label htmlFor={`payAmt-${c.id}`}>{t('tr.pay.amount')}, €</label>
                  <input id={`payAmt-${c.id}`} type="number" min="0" step="any" value={payAmt} onChange={(e) => setPayAmt(e.target.value)} autoFocus /></div></div>
                <PayMethods t={t} value={payM} onChange={setPayM} />
                <div style={{ display: 'flex', gap: '.4rem' }}>
                  <button type="button" className="btn btn--line btn--xs" onClick={() => setPayOpen(false)}>{t('dash.cancel')}</button>
                  <button type="button" className="btn btn--primary btn--xs" disabled={!(Number(payAmt) > 0)} onClick={savePay}><Icon name="check" size="xs" /> {t('tr.pay.save')}</button>
                </div>
              </div>
            ) : (due > 0 || !finished) && (
              <button type="button" className="btn btn--soft btn--xs" style={{ marginTop: '.6rem' }} onClick={() => { setPayAmt(String(due > 0 ? due : plan.price || '')); setPayOpen(true); }}><Icon name="wallet" size="xs" /> {t('tr.pay.mark')}</button>
            )}
          </div>
        </div>
      )}
    </div>
  );
}

/* «Записать собаку» on a track: one of my students who is not on this course yet (a new dog starts with «Добавить ученика»).
   A private course: enrolled at once. A group course: into its only group with a free place, else the dialog asks which group. */
function EnrolPick({ pid, onDone }) {
  const { t } = useFmt();
  const d = useDash();
  const [find, setFind] = useState('');
  const isGroup = d.programs[pid]?.kind === 'group';
  const pool = Object.entries(d.activeStudents).filter(([, s]) => !courseFor(d, s, pid))
    .filter(([, s]) => !find.trim() || [s.pet, s.breed, ownerOf(s.owner).name].join(' ').toLowerCase().includes(find.trim().toLowerCase()) || phoneHit(s.phone, find))
    .sort((a, b) => a[1].pet.localeCompare(b[1].pet));
  function pick(id) {
    if (!isGroup) { if (d.enroll(id, pid)) onDone(); return; }
    const cap = Math.max(1, Number(d.programs[pid].capacity) || 1);
    const first = {};
    d.sessions.filter((x) => x.groupId && x.program === pid && x.status === 'booked').forEach((x) => { if (!first[x.groupId] || x.start < first[x.groupId].start) first[x.groupId] = x; });
    const open = Object.entries(first).filter(([, x]) => x.students.length < cap);
    if (open.length === 1) { if (d.setGroupDogs(open[0][0], [...open[0][1].students, id]) !== false) onDone(); return; }
    onDone(); d.openStudent({ student: id, program: pid });
  }
  return (
    <div className="trg-pick trs-enrol">
      <div className="field field--pill"><Icon name="search" size="sm" /><div className="field__body">
        <input autoFocus placeholder={t('tr.grp.find')} aria-label={t('tr.grp.find')} value={find} onChange={(e) => setFind(e.target.value)}
          onKeyDown={(e) => { if (e.key === 'Escape') onDone(); if (e.key === 'Enter' && pool[0]) { e.preventDefault(); pick(pool[0][0]); } }} />
      </div></div>
      <div className="trg-pick__list">
        {pool.slice(0, 8).map(([id, s]) => (
          <button key={id} type="button" className="trg-pick__row" onClick={() => pick(id)}>
            <img src={s.img} alt="" /><b>{s.pet}</b><small>{[s.breed, ownerOf(s.owner).name].filter(Boolean).join(' · ')}</small><Icon name="plus" size="xs" />
          </button>
        ))}
        {!pool.length && <p className="muted" style={{ fontSize: '.8rem', margin: '.25rem .25rem 0' }}>{t(find.trim() ? 'tr.stu.empty' : 'tr.lane.allOn')}</p>}
      </div>
      <div className="trg-pick__foot">
        <span className="muted" style={{ fontSize: '.76rem' }}>{t('tr.lane.newHint')}</span>
        <button type="button" className="btn btn--line btn--xs" onClick={onDone}>{t('tr.grp.done')}</button>
      </div>
    </div>
  );
}

/* Groups: a group course booked as a set (sessions sharing a groupId), as cards in a grid — the course, weekday and time,
   every date (held ones ticked, the next one lit), the dogs as faces with the free places as empty seats;
   dogs are added / taken out here for every session not held yet. A dashed card at the end starts a new group. */
function Groups({ onPick, onNew }) {
  const f = useFmt();
  const d = useDash();
  const { t } = f;
  const byId = {};
  d.sessions.filter((x) => x.groupId).forEach((x) => { (byId[x.groupId] = byId[x.groupId] || []).push(x); });
  const now = new Date();
  const groups = Object.entries(byId).map(([gid, list]) => {
    const ses = [...list].sort((a, b) => a.start - b.start);
    const upcoming = ses.filter((x) => x.status === 'booked');
    const dogs = (upcoming[0] || ses[ses.length - 1]).students;
    return { gid, ses, upcoming, dogs, program: ses[0].program, over: !upcoming.length };
  }).sort((a, b) => (a.over - b.over) || (a.ses[0].start - b.ses[0].start));
  const openSession = (s) => { d.setWeekOffset(Math.floor((s.start - weekRange(0).start) / (7 * 864e5))); d.setSelSession(s.id); d.go('schedule'); };

  return (
    <div className="trg">
      {groups.map((g) => <GroupCard key={g.gid} g={g} now={now} onPick={onPick} openSession={openSession} />)}
      {onNew && (
        <button type="button" className="trg-new" onClick={onNew}>
          <Icon name="plus" size="sm" /><b>{t('tr.grp.new')}</b><small>{groups.length ? t('tr.grp.newHint') : t('tr.grp.none')}</small>
        </button>
      )}
    </div>
  );
}

function GroupCard({ g, now, onPick, openSession }) {
  const f = useFmt();
  const d = useDash();
  const { t } = f;
  const [adding, setAdding] = useState(false);
  const [find, setFind] = useState('');
  const prog = d.programs[g.program] || {};
  const cap = Math.max(1, Number(prog.capacity) || g.dogs.length || 1);
  const first = g.upcoming[0] || g.ses[0];
  const wd = capFirst(new Intl.DateTimeFormat(f.locale, { weekday: 'long' }).format(first.start));
  const doneN = g.ses.filter((x) => x.status === 'done').length;
  const nextId = g.upcoming.find((x) => x.start > now)?.id;
  const full = g.dogs.length >= cap;
  const pool = Object.entries(d.activeStudents).filter(([id]) => !g.dogs.includes(id))
    .filter(([, s]) => !find.trim() || [s.pet, s.breed, ownerOf(s.owner).name].join(' ').toLowerCase().includes(find.trim().toLowerCase()))
    .sort((a, b) => a[1].pet.localeCompare(b[1].pet)).slice(0, 8);
  const add = (id) => { if (full) return; d.setGroupDogs(g.gid, [...g.dogs, id]); setFind(''); if (g.dogs.length + 1 >= cap) setAdding(false); };
  const remove = (id) => d.setGroupDogs(g.gid, g.dogs.filter((x) => x !== id));

  // a group set up by mistake can go while none of its sessions has been held
  const [ask, setAsk] = useState(false);
  const canDelete = g.ses.every((x) => x.status === 'booked' && !x.offerId);
  const pets = g.dogs.map((id) => d.students[id]?.pet).filter(Boolean);

  return (
    <article className={`card card--line trg-card${g.over ? ' is-over' : ''}`}>
      <header className="trg-card__head">
        <div className="trg-card__ttl">
          <h3>{d.progName(g.program)}</h3>
          <p>{t('tr.grp.when', { day: wd, time: hhmm(first.start) })} · {t('tr.grp.progress', { done: doneN, total: g.ses.length })}</p>
        </div>
        {!ask && (
          <MoreMenu label={t('gr.act.more')}>
            <button type="button" role="menuitem" className="gr-more__item gr-more__item--danger"
              onClick={() => (canDelete ? setAsk(true) : d.toast(t('tr.grp.delHeld')))}>
              <Icon name="trash-2" size="xs" /> {t('tr.grp.del')}
            </button>
          </MoreMenu>
        )}
      </header>
      {ask && (
        <div className="trg-ask" role="alertdialog" aria-label={t('tr.grp.del')}>
          <b>{t('tr.grp.delT', { program: d.progName(g.program) })}</b>
          <p>{t('tr.grp.delLead', { n: g.ses.length })}{pets.length > 0 && <> {t('tr.grp.delDogs', { pets: pets.join(', ') })}</>}</p>
          <div className="trg-ask__acts">
            <button type="button" className="btn btn--line btn--sm" onClick={() => setAsk(false)}>{t('dash.cancel')}</button>
            <button type="button" className="btn btn--danger btn--sm" onClick={() => d.deleteGroup(g.gid)}><Icon name="trash-2" size="sm" /> {t('tr.grp.delYes')}</button>
          </div>
        </div>
      )}

      <div className="trg-card__dates">
        {g.ses.map((s) => (
          <button key={s.id} type="button" className={`trg-date${s.status === 'done' ? ' is-done' : ''}${s.id === nextId ? ' is-next' : ''}`} onClick={() => openSession(s)} title={t('tr.grp.openDate')}>
            {s.status === 'done' && <Icon name="check" size="xs" />}{f.shortDate(ymd(s.start))}
          </button>
        ))}
      </div>

      <div className="trg-card__dogs">
        <span className="trg-seats">
          {g.dogs.map((id) => {
            const s = d.students[id]; if (!s) return null;
            return (
              <span key={id} className="trg-face">
                <button type="button" className="trg-face__img" title={`${s.pet} · ${ownerOf(s.owner).name}`} aria-label={s.pet} onClick={() => onPick(id)}><img src={s.img} alt="" /></button>
                {!g.over && <button type="button" className="trg-face__x" aria-label={`${t('tr.grp.remove')}: ${s.pet}`} title={t('tr.grp.remove')} onClick={() => remove(id)}><Icon name="x" size="xs" /></button>}
              </span>
            );
          })}
          {!g.over && Array.from({ length: Math.max(0, Math.min(cap, 8) - g.dogs.length) }, (_, i) => <span key={i} className="trg-seat" aria-hidden="true" />)}
        </span>
        <span className={`pill ${full ? 'pill--amber' : 'pill--muted'}`}><Icon name="paw-print" size="xs" /> {g.dogs.length}/{cap}</span>
      </div>
      {g.dogs.length > 0 && <p className="trg-card__names">{g.dogs.map((id) => d.students[id]?.pet).filter(Boolean).join(', ')}</p>}

      {!g.over && !full && !adding && (
        <button type="button" className="btn btn--line btn--sm trg-add" onClick={() => setAdding(true)}><Icon name="plus" size="xs" /> {t('tr.grp.add')}</button>
      )}

      {adding && (
        <div className="trg-pick">
          <div className="field field--pill"><Icon name="search" size="sm" /><div className="field__body">
            <input autoFocus placeholder={t('tr.grp.find')} aria-label={t('tr.grp.find')} value={find} onChange={(e) => setFind(e.target.value)}
              onKeyDown={(e) => { if (e.key === 'Escape') setAdding(false); if (e.key === 'Enter' && pool[0]) { e.preventDefault(); add(pool[0][0]); } }} />
          </div></div>
          <div className="trg-pick__list">
            {pool.map(([id, s]) => (
              <button key={id} type="button" className="trg-pick__row" onClick={() => add(id)}>
                <img src={s.img} alt="" /><b>{s.pet}</b><small>{[s.breed, ownerOf(s.owner).name].filter(Boolean).join(' · ')}</small><Icon name="plus" size="xs" />
              </button>
            ))}
            {!pool.length && <p className="muted" style={{ fontSize: '.8rem', margin: '.25rem .25rem 0' }}>{t('tr.stu.empty')}</p>}
          </div>
          <div className="trg-pick__foot">
            <span className="muted" style={{ fontSize: '.76rem' }}>{t('tr.lane.newHint')}</span>
            <button type="button" className="btn btn--line btn--xs" onClick={() => setAdding(false)}>{t('tr.grp.done')}</button>
          </div>
        </div>
      )}
    </article>
  );
}
