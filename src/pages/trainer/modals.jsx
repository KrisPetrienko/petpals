/* Trainer dialogs: new / edit session, and the session report (skills, homework, notes → owners + earnings). */
import { useEffect, useRef, useState } from 'react';
import Icon from '../../components/Icon.jsx';
import Modal from '../../components/Modal.jsx';
import { marketOf } from '../../lib/markets.js';
import { curSymbol, eurTo, flagError, initialsAvatar, isPhone, phoneHit, phoneInput, priceIn, readImages, toEur, notPast, ymd } from '../../lib/utils.js';
import { useDash, useFmt } from '../dashboard/shared.jsx';
import { hhmm, ownerOf } from '../provider/shared.jsx';
import { LOCATIONS, SKILLS } from './data.js';
import { PLAN, PayMethods, SkillDots, activeCourses, courseFor, courseOfSession, courseTotal, coursesOf, dueOf, focusOf, minOf, overlaps, skillLabel } from './shared.jsx';

export function SessionModal({ state }) {
  const f = useFmt();
  const d = useDash();
  const { t } = f;
  const open = !!state;
  const editing = state?.id != null ? d.sessions.find((s) => s.id === state.id) : null;
  // «Новая группа» (preset.groupOnly): only my group courses are offered; otherwise every course that is on
  const groupOnly = !editing && !!state?.preset?.groupOnly;
  const offered = Object.entries(d.programs).filter(([, p]) => p.on && (!groupOnly || p.kind === 'group')).map(([k]) => k);
  const pc = f.currency; // the session price is typed in the top-bar currency

  const [program, setProgram] = useState('');
  const [dogs, setDogs] = useState([]);
  const [date, setDate] = useState(ymd(new Date()));
  const [time, setTime] = useState('10:00');
  const [location, setLocation] = useState('park');
  const [topic, setTopic] = useState('');
  // Session price: the amount as typed + the currency it was typed in (shown exactly again in that currency)
  const [price, setPriceRaw] = useState('');
  const [priceC, setPriceC] = useState(pc);
  const setPrice = (v, c = pc) => { setPriceRaw(v); setPriceC(c); };
  const [error, setError] = useState('');
  const [repeat, setRepeat] = useState(1); // a new private session: how many sessions to book at once
  const [plan, setPlanMode] = useState('weekly'); // weekly = same weekday and time · free = own date and time for each session
  const [extra, setExtra] = useState([]); // free mode: sessions 2…n as { date, time } (session 1 = date / time above)
  const dogsRef = useRef();
  const whenRef = useRef();

  // Per-session price in the bar currency, from the course price as the trainer typed it
  // individual request: the price per session from the student's plan
  const planPriceIn = (sid) => { const pl = courseFor(d, d.students[sid], PLAN)?.plan; return pl ? Number(priceIn(pl.amount ?? pl.price, pl.cur || 'EUR', pc)) || 0 : 0; };
  // sessions still to book for a dog on this course: its sessions minus the ones done and the ones already booked for it
  const leftFor = (sid, prog = program) => {
    const c = courseFor(d, d.students[sid], prog);
    if (!c) return 1;
    const booked = d.sessions.filter((x) => x.students.includes(sid) && x.status === 'booked' && x.id !== editing?.id
      // linked to a course → that one; an empty link = on no course (a removed one): never counted by its programme
      && (x.courses && sid in x.courses ? x.courses[sid] === c.id : x.program === prog)).length;
    return Math.max(1, courseTotal(d, c) - (c.done || 0) - booked);
  };
  // the same sums for the hint under the counter: package size, done, already booked — so «5» is never a mystery
  const packOf = (sid, prog = program) => {
    const c = courseFor(d, d.students[sid], prog);
    if (!c) return null;
    const booked = d.sessions.filter((x) => x.students.includes(sid) && x.status === 'booked' && x.id !== editing?.id
      && (x.courses && sid in x.courses ? x.courses[sid] === c.id : x.program === prog)).length;
    return { total: courseTotal(d, c), done: c.done || 0, booked };
  };
  // a dog's first running course that a private session can be booked for (an individual request or a private course)
  const privateCourseOf = (sid) => activeCourses(d, d.students[sid]).find((c) => c.program === PLAN || (d.programs[c.program]?.on && d.programs[c.program]?.kind !== 'group'));
  const perSessionIn = (k) => {
    const v = d.programList?.[k];
    if (!v) return 0;
    const per = (Number(priceIn(v.price, v.cur || 'EUR', pc)) || 0) / Math.max(1, Number(v.sessions) || 1);
    return pc === 'UAH' ? Math.round(per) : Math.round(per * 100) / 100;
  };

  useEffect(() => {
    if (!open) return;
    setError(''); setPlanMode('weekly'); setExtra([]);
    if (editing) {
      setProgram(editing.program); setDogs([...editing.students]); setDate(ymd(editing.start)); setTime(hhmm(editing.start));
      setLocation(editing.location); setTopic(editing.topic || ''); if (editing.amount != null && editing.cur) setPrice(String(editing.amount), editing.cur); else setPrice(String(eurTo(editing.price, pc)));
    } else {
      const p = state.preset || {};
      // from a dog's card: the course asked for, else its running one, else my first course
      const st = p.student && d.students[p.student];
      const byId = p.course && coursesOf(st).find((c) => c.id === p.course);
      const prog = p.program || byId?.program || (st && (privateCourseOf(p.student) || activeCourses(d, st)[0])?.program) || offered[0] || '';
      setProgram(prog); setDogs(p.student ? [p.student] : []); const day = p.date || ymd(new Date()); setDate(day); setTime(notPast(day, p.time || '10:00', 15));
      setLocation(d.programs[prog]?.kind === 'group' ? 'studio' : 'park'); setTopic('');
      setPrice(String(prog === PLAN && p.student ? planPriceIn(p.student) : perSessionIn(prog)));
      setRepeat(d.programs[prog]?.kind === 'group' ? Math.max(1, Number(d.programs[prog].sessions) || 1) : p.student ? leftFor(p.student, prog) : 1);
    }
  }, [open, state?.id, state?.preset]); // eslint-disable-line react-hooks/exhaustive-deps

  const prog = d.programs[program];
  const group = prog?.kind === 'group';
  const cap = group ? prog.capacity : 1;
  const start = new Date(`${date}T${time || '00:00'}`);
  const mins = minOf(d, program, d.students[dogs[0]]);
  const end = new Date(start.getTime() + mins * 60e3);
  // a series (new private session, repeat > 1): every week at the same time, or each session on its own day and time
  // a group is booked as a whole set too (the course's sessions, every week) — dogs join it now or later
  const count = !editing ? Math.max(1, Math.min(30, Number(repeat) || 1)) : 1;
  const groupSet = editing?.groupId ? d.sessions.filter((x) => x.groupId === editing.groupId && x.status === 'booked' && x.start >= editing.start).length : 0;
  const free = count > 1 && plan === 'free';
  const wk = (dt, i) => { const x = new Date(dt); x.setDate(x.getDate() + 7 * i); return x; };
  const addDays = (iso, n) => { const x = new Date(`${iso}T12:00`); x.setDate(x.getDate() + n); return ymd(x); };
  const rows = [{ date, time }, ...extra].slice(0, count);
  const slotOf = (r) => { const s0 = new Date(`${r.date}T${r.time || '00:00'}`); return { start: s0, end: new Date(s0.getTime() + mins * 60e3) }; };
  const series = free ? rows.map(slotOf) : Array.from({ length: count }, (_, i) => ({ start: wk(start, i), end: wk(end, i) }));
  // what is wrong with one session of the list: a day off, another session of mine, or another one of this list
  const busyWith = (sl, i, list = series) => d.sessions.find((s) => s.id !== editing?.id && ['booked', 'inProgress'].includes(s.status) && overlaps(s, sl))
    || (list.findIndex((o, j) => j !== i && overlaps(o, sl)) >= 0 ? { own: list.findIndex((o, j) => j !== i && overlaps(o, sl)) + 1 } : null);
  const problemOf = (sl, i) => {
    if (!sl.start.getTime()) return null;
    // a time already gone can't be booked (editing a session without moving it is fine)
    if (sl.start < new Date() && !(editing && editing.start.getTime() === sl.start.getTime())) return { past: true };
    if (d.blocked.includes(ymd(sl.start))) return { off: true };
    const b = busyWith(sl, i);
    return b ? (b.own ? { own: b.own } : { clash: b }) : null;
  };
  const problems = series.map(problemOf);
  const bad = problems.findIndex(Boolean);
  const problemText = (p) => (p.past ? t('pro.slot.past') : p.off ? t('tr.ses.dayOff') : p.own ? t('tr.ses.clashOwn', { n: p.own }) : t('tr.ses.busy', { what: d.sessionTitle(p.clash), time: hhmm(p.clash.start) }));
  // the nearest free time that day (from the wanted time on, then from the morning), 08:00–21:00 in 15-minute steps
  function freeTime(i) {
    const sl = series[i];
    const day = ymd(sl.start);
    const want = sl.start.getHours() * 60 + sl.start.getMinutes();
    const tries = [];
    for (let m = want + 15; m + mins <= 21 * 60; m += 15) tries.push(m);
    for (let m = 8 * 60; m < want; m += 15) tries.push(m);
    for (const m of tries) {
      const tm = `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`;
      const cand = slotOf({ date: day, time: tm });
      if (cand.start < new Date()) continue; // only times still ahead
      if (!busyWith(cand, i, series.map((x, j) => (j === i ? cand : x)))) return tm;
    }
    return null;
  }
  // a fix for one session: in the weekly mode it turns the series into "own day and time" with only that one moved
  function moveTo(i, tm) {
    setError('');
    if (i === 0) { setTime(tm); if (!free && count > 1) { setExtra(series.slice(1).map((sl) => ({ date: ymd(sl.start), time: hhmm(sl.start) }))); setPlanMode('free'); } return; }
    const list = free ? rows.slice(1) : series.slice(1).map((sl) => ({ date: ymd(sl.start), time: hhmm(sl.start) }));
    setExtra(list.map((r, j) => (j === i - 1 ? { ...r, time: tm } : r)));
    setPlanMode('free');
  }
  function setRow(i, k, v) {
    setError('');
    if (i === 0) { if (k === 'date') setDate(v); else setTime(v); return; }
    setExtra((x) => x.map((r, j) => (j === i - 1 ? { ...r, [k]: v } : r)));
  }
  function setCount(n) {
    setRepeat(n); setError('');
    // new sessions in the free mode: a week after the last one, at its time
    setExtra((x) => { const list = [...x]; while (list.length < n - 1) { const last = list[list.length - 1] || { date, time }; list.push({ date: addDays(last.date, 7), time: last.time }); } return list; });
  }
  function pickPlan(m) {
    setError('');
    if (m === 'free') setExtra(series.slice(1).map((sl) => ({ date: ymd(sl.start), time: hhmm(sl.start) })));
    setPlanMode(m);
  }

  function pickProgram(k) {
    setProgram(k);
    setPrice(String(k === PLAN && dogs[0] ? planPriceIn(dogs[0]) : perSessionIn(k)));
    const g = d.programs[k].kind === 'group';
    setLocation(g ? 'studio' : 'park');
    if (!g && dogs.length > 1) setDogs(dogs.slice(0, 1));
    if (!g && !editing && dogs[0]) setCount(leftFor(dogs[0], k));
    if (g && !editing) setCount(Math.max(1, Number(d.programs[k].sessions) || 1));
    setError('');
  }
  function toggleDog(id) {
    setError('');
    if (!group) {
      setDogs([id]);
      // the dog's own course: if it isn't on the one picked, switch to the course it is on (its price and sessions left)
      if (!editing) {
        let k = program;
        if (!courseFor(d, d.students[id], program)) { const c = privateCourseOf(id); if (c) k = c.program; }
        if (k !== program) { setProgram(k); setLocation('park'); }
        if (k !== program || k === PLAN) setPrice(String(k === PLAN ? planPriceIn(id) : perSessionIn(k)));
        setCount(leftFor(id, k));
      }
      return;
    }
    if (dogs.includes(id)) { setDogs(dogs.filter((x) => x !== id)); return; }
    if (dogs.length >= cap) { setError(t('tr.ses.full', { n: cap })); return; }
    setDogs([...dogs, id]);
  }

  function onSubmit(e) {
    e.preventDefault();
    if (!dogs.length && !group) { flagError(dogsRef.current); setError(t('tr.ses.needDog')); return; }
    // a problem with the date / time: it is shown right under the fields — bring them into view
    if (bad >= 0 || series.some((sl) => !sl.start.getTime())) { whenRef.current?.scrollIntoView({ block: 'center', behavior: 'smooth' }); flagError(whenRef.current); return; }
    if (group && dogs.length > cap && dogs.length > (editing?.students.length || 0)) { flagError(dogsRef.current); setError(t('tr.ses.full', { n: cap })); return; }
    const ok = d.saveSession({ id: editing?.id, program, kind: prog.kind, students: dogs, start, end, location, topic: topic.trim(), price: Math.max(0, toEur(Number(price) || 0, priceC)), amount: Math.max(0, Number(price) || 0), cur: priceC,
      ...(count > 1 ? { repeat: count, slots: series } : {}) });
    if (ok === false) return;
    d.closeModal();
  }

  return (
    <Modal open={open} onClose={d.closeModal} labelledBy="sesTitle" panelAs="form" panelProps={{ noValidate: true, onSubmit }}>
      <div className="dash-modal__head">
        <h2 id="sesTitle">{t(editing ? 'tr.ses.edit' : group ? 'tr.grp.new' : 'tr.ses.new')}</h2>
        <button type="button" className="icon-btn icon-btn--plain" data-close aria-label={t('dash.close')}><Icon name="x" /></button>
      </div>
      <div className="dash-modal__body">
        <div>
          <p className="dash-label">{t('tr.ses.program')}</p>
          <div className="dash-chips">
            {offered.map((k) => (
              <button key={k} type="button" className="chip" aria-pressed={program === k} onClick={() => pickProgram(k)}>
                <Icon name={d.programs[k].kind === 'group' ? 'users' : 'user'} size="xs" /> {d.progName(k)}
              </button>
            ))}
          </div>
        </div>
        <div ref={dogsRef}>
          <p className="dash-label">{group ? t('tr.ses.dogs', { n: cap }) : t('tr.ses.dog')} {group && <span className="muted">· {dogs.length}/{cap}</span>}</p>
          {/* a group takes only dogs I already have: a new student is added first with «Добавить ученика» */}
          <DogPicker
            pool={{ ...d.activeStudents, ...Object.fromEntries((editing?.students || []).map((x) => [x, d.students[x]]).filter(([, s]) => s)) }}
            picked={dogs} group={group} onToggle={toggleDog}
            onAdd={editing || group ? null : () => d.openStudent({ back: { date, time, program } })} />
          {!Object.keys(d.activeStudents).length && <p className="muted" style={{ fontSize: '.8rem', marginTop: '.35rem' }}>{t('tr.sm.none')}</p>}
          {group && !editing && <p className="tr-enroll-note"><Icon name="users" size="xs" /> {t('tr.grp.later')}</p>}
          {group && groupSet > 1 && <p className="tr-enroll-note"><Icon name="repeat" size="xs" /> {t('tr.grp.applyAll', { n: groupSet })}</p>}
          {(() => {
            if (editing || program === PLAN || !d.programs[program]) return null;
            const newcomers = dogs.filter((x) => !courseFor(d, d.students[x], program)).map((x) => d.students[x]?.pet);
            return newcomers.length ? <p className="tr-enroll-note"><Icon name="graduation-cap" size="xs" /> {t('tr.ses.willEnroll', { pet: newcomers.join(', '), program: d.progName(program) })}</p> : null;
          })()}
          {!editing && program === PLAN && dogs[0] && !courseFor(d, d.students[dogs[0]], PLAN) && <p className="tr-enroll-note"><Icon name="info" size="xs" /> {t('tr.ses.oneOff')}</p>}
        </div>
        {/* When: how many sessions, then their dates — any problem is shown right here, next to the date that has it */}
        <div className="tr-when" ref={whenRef}>
          {!editing && (
            <div className="tr-repeat">
              <span className="dash-label" style={{ margin: 0 }}>{t('tr.ses.repeat')}</span>
              <div className="tr-stepper">
                <button type="button" aria-label="−" disabled={count <= 1} onClick={() => setCount(count - 1)}><Icon name="minus" size="xs" /></button>
                <b>{count}</b>
                <button type="button" aria-label="+" disabled={count >= 30} onClick={() => setCount(count + 1)}><Icon name="plus" size="xs" /></button>
              </div>
              {!group && dogs[0] && courseFor(d, d.students[dogs[0]], program) && courseTotal(d, courseFor(d, d.students[dogs[0]], program)) > 0 && (() => {
                const pk = packOf(dogs[0]);
                return <small className="muted">{pk && (pk.done || pk.booked) ? t('tr.ses.leftOf', { total: pk.total, done: pk.done, booked: pk.booked, n: Math.max(0, pk.total - pk.done - pk.booked) }) : t('tr.ses.left', { n: leftFor(dogs[0]) })}</small>;
              })()}
            </div>
          )}
          {count > 1 && (
            <div className="gr-seg tr-when__mode" role="group" aria-label={t('tr.ses.repeat')}>
              <button type="button" aria-pressed={!free} onClick={() => pickPlan('weekly')}><Icon name="repeat" size="xs" /> {t('tr.ses.mode.weekly')}</button>
              <button type="button" aria-pressed={free} onClick={() => pickPlan('free')}><Icon name="calendar-days" size="xs" /> {t('tr.ses.mode.free')}</button>
            </div>
          )}
          {!free ? (
            <>
              <div className="dash-grid-2" style={{ gridTemplateColumns: 'minmax(0, 1fr) minmax(0, 1fr)' }}>
                <div className={`field${problems[0] ? ' is-invalid' : ''}`}><Icon name="calendar-days" /><div className="field__body"><label htmlFor="sesDate">{count > 1 ? t('tr.ses.firstDate') : t('tr.ses.date')}</label>
                  <input id="sesDate" type="date" value={date} onChange={(e) => setRow(0, 'date', e.target.value)} /></div></div>
                <div className={`field${problems[0] ? ' is-invalid' : ''}`}><Icon name="clock" /><div className="field__body"><label htmlFor="sesTime">{t('tr.ses.time')}</label>
                  <input id="sesTime" type="time" step="900" value={time} onChange={(e) => setRow(0, 'time', e.target.value)} /></div></div>
              </div>
              {count > 1 && (
                <div className="tr-dates">
                  {series.map((sl, i) => (
                    <span key={i} className={`tr-date${problems[i] ? ' is-bad' : ''}`}>{problems[i] && <Icon name="alert-triangle" size="xs" />}{f.shortDate(ymd(sl.start))}</span>
                  ))}
                </div>
              )}
            </>
          ) : (
            <ol className="tr-rows">
              {rows.map((r, i) => (
                <li key={i} className={problems[i] ? 'is-bad' : ''}>
                  <span className="tr-rows__n">{i + 1}</span>
                  <input type="date" aria-label={`${t('tr.ses.date')} ${i + 1}`} id={i === 0 ? 'sesDate' : undefined} value={r.date} onChange={(e) => setRow(i, 'date', e.target.value)} />
                  <input type="time" step="900" aria-label={`${t('tr.ses.time')} ${i + 1}`} id={i === 0 ? 'sesTime' : undefined} value={r.time} onChange={(e) => setRow(i, 'time', e.target.value)} />
                  {problems[i] ? <Icon name="alert-triangle" size="sm" className="tr-rows__st" /> : <Icon name="check" size="sm" className="tr-rows__st tr-rows__st--ok" />}
                </li>
              ))}
            </ol>
          )}
          {problems.map((p, i) => {
            if (!p) return null;
            const tm = p.off ? null : freeTime(i);
            return (
              <div key={i} className="tr-clash" role="alert">
                <Icon name="alert-triangle" size="sm" />
                <span><b>{count > 1 ? `${i + 1}. ` : ''}{f.shortDate(ymd(series[i].start))}, {hhmm(series[i].start)}</b> — {problemText(p)}</span>
                {tm && <button type="button" className="btn btn--soft btn--xs" onClick={() => moveTo(i, tm)}><Icon name="clock" size="xs" /> {t('tr.ses.moveTo', { time: tm })}</button>}
              </div>
            );
          })}
          {free && <p className="muted" style={{ fontSize: '.75rem' }}>{t('tr.ses.laterHint')}</p>}
        </div>
        <div>
          <p className="dash-label">{t('tr.ses.place')}</p>
          <div className="dash-chips">{LOCATIONS.map((l) => <button key={l} type="button" className="chip" aria-pressed={location === l} onClick={() => setLocation(l)}>{t('tr.loc.' + l)}</button>)}</div>
        </div>
        <div className="dash-grid-2">
          <div className="field"><Icon name="sparkles" /><div className="field__body"><label htmlFor="sesTopic">{t('tr.ses.topic')}</label>
            <input id="sesTopic" placeholder={t('tr.ses.topicPh')} value={topic} onChange={(e) => setTopic(e.target.value)} /></div></div>
          <div className="field"><Icon name="wallet" /><div className="field__body"><label htmlFor="sesPrice">{t('tr.ses.price')}, {curSymbol(pc)}{group ? ' / 🐶' : ''}</label>
            <input id="sesPrice" type="number" min="0" step="any" value={price === '' ? '' : priceIn(price, priceC, pc)} onChange={(e) => setPrice(e.target.value)} /></div></div>
        </div>
        <div className="gr-quote">
          <span><small className="muted" style={{ display: 'block' }}>{t('gr.appt.duration')}</small><b style={{ fontSize: '1rem' }}>{t('gr.min', { n: mins })} · {hhmm(start)}–{hhmm(end)}</b></span>
          <span style={{ textAlign: 'right' }}><small className="muted" style={{ display: 'block' }}>{t('gr.appt.total')}</small><b>{f.money(toEur(Number(price) || 0, priceC) * Math.max(1, group ? dogs.length : 1) * count)}</b></span>
        </div>
        {error && <div className="dash-policy dash-policy--warn"><Icon name="alert-triangle" size="sm" /><span>{error}</span></div>}
      </div>
      <div className="dash-modal__foot tr-sm__foot">
        {editing && <button type="button" className="btn btn--ghost-danger btn--sm" style={{ marginRight: 'auto' }} onClick={() => { if (editing.offerId || editing.kind === 'group') { d.closeModal(); d.cancelSession(editing); } else d.openMiss(editing.id, 'cancel'); }}>{t('tr.ses.cancel')}</button>}
        <button type="button" className="btn btn--line btn--sm" data-close>{t('dash.cancel')}</button>
        <button type="submit" className="btn btn--primary btn--sm"><Icon name="calendar-check" size="sm" /> {t(editing ? 'tr.ses.update' : 'tr.ses.save')}</button>
      </div>
    </Modal>
  );
}

export function ReportModal({ id }) {
  const f = useFmt();
  const d = useDash();
  const { t } = f;
  const live = id != null ? d.sessions.find((s) => s.id === id) : null;
  const last = useRef(null);
  if (live) last.current = live;
  const s = last.current;

  const [skills, setSkills] = useState({});
  const [present, setPresent] = useState({});
  const [homework, setHomework] = useState('');
  const [notes, setNotes] = useState('');
  const [send, setSend] = useState(true);
  const [pay, setPay] = useState({}); // { [studentId]: method | '' } — paid for this session (individual request, pay per session)

  useEffect(() => {
    if (!live) return;
    setSkills(Object.fromEntries(live.students.map((sid) => [sid, { ...(d.students[sid]?.skills || {}) }])));
    setPresent(Object.fromEntries(live.students.map((sid) => [sid, live.attendance[sid] !== false])));
    setHomework(live.students.length === 1 ? (d.students[live.students[0]]?.homework || '') : '');
    setNotes(''); setSend(true);
    setPay(Object.fromEntries(live.students.filter((sid) => courseOfSession(d, live, sid)?.plan?.pay === 'session').map((sid) => [sid, 'cash'])));
  }, [id]); // eslint-disable-line react-hooks/exhaustive-deps

  const attended = s ? s.students.filter((sid) => present[sid]) : [];
  const planOf = (sid) => courseOfSession(d, s, sid)?.plan || null;
  const perSession = (sid) => Number(planOf(sid)?.price) || s?.price || 0;
  // individual request: only money actually received now counts (package paid up front = nothing new)
  const paidNow = Object.fromEntries(attended.filter((sid) => pay[sid]).map((sid) => [sid, { amount: perSession(sid), method: pay[sid] }]));
  // a dog booked through PetPals is paid by its booking (escrow), not by this report: not counted here, named below
  const viaApp = attended.filter((sid) => String(sid).startsWith('m-'));
  const earned = s ? attended.filter((sid) => !viaApp.includes(sid)).reduce((n, sid) => n + (planOf(sid) ? (paidNow[sid]?.amount || 0) : s.price), 0) : 0;

  function onSubmit(e) {
    e.preventDefault();
    if (!live) return;
    d.finishSession(live, { skills, present, homework: homework.trim(), notes: notes.trim(), send, earned, paidNow });
    d.closeModal();
  }

  return (
    <Modal open={id != null} onClose={d.closeModal} labelledBy="repTitle" panelAs="form" panelProps={{ noValidate: true, onSubmit }}>
      <div className="dash-modal__head">
        <h2 id="repTitle">{t('tr.rep.title')}{s ? ` · ${d.sessionTitle(s)}` : ''}</h2>
        <button type="button" className="icon-btn icon-btn--plain" data-close aria-label={t('dash.close')}><Icon name="x" /></button>
      </div>
      <div className="dash-modal__body">
        <p className="muted" style={{ fontSize: '.88rem' }}>{t('tr.rep.lead')}{s?.topic ? ` 🎯 ${s.topic}` : ''}</p>
        {s && s.students.map((sid) => {
          const st = d.students[sid];
          if (!st) return null;
          return (
            <div key={sid} className={`tr-report-dog${present[sid] ? '' : ' is-absent'}`}>
              <div className="tr-report-dog__head">
                <img src={st.img} alt="" />
                <b style={{ flex: 1 }}>{st.pet} <span className="muted" style={{ fontWeight: 400, fontSize: '.8rem' }}>· {ownerOf(st.owner).name}</span></b>
                {s.kind === 'group' && (
                  <label className="dash-check" style={{ margin: 0 }}>
                    <input type="checkbox" checked={!present[sid]} onChange={(e) => setPresent((p) => ({ ...p, [sid]: !e.target.checked }))} /> <span>{t('tr.rep.absent')}</span>
                  </label>
                )}
              </div>
              {present[sid] && (
                <div className="tr-skills">
                  {focusOf(st).map((k) => (
                    <div key={k}><span>{skillLabel(t, k)}</span>
                      <SkillDots label={skillLabel(t, k)} value={skills[sid]?.[k] ?? 0} onChange={(v) => setSkills((x) => ({ ...x, [sid]: { ...x[sid], [k]: v } }))} />
                    </div>
                  ))}
                </div>
              )}
              {present[sid] && planOf(sid)?.pay === 'session' && (
                <div className="tr-paynow">
                  <label className="dash-check" style={{ margin: 0 }}><input type="checkbox" checked={!!pay[sid]} onChange={(e) => setPay((x) => ({ ...x, [sid]: e.target.checked ? 'cash' : '' }))} /> <span>{t('tr.rep.payNow')} · <b>{f.money(perSession(sid))}</b></span></label>
                  {pay[sid] && <PayMethods t={t} value={pay[sid]} onChange={(m) => setPay((x) => ({ ...x, [sid]: m }))} />}
                </div>
              )}
              {present[sid] && planOf(sid)?.pay === 'package' && dueOf(courseOfSession(d, s, sid)) > 0 && <p className="tr-due"><Icon name="alert-circle" size="xs" /> {t('tr.rep.payDue', { amount: f.money(dueOf(courseOfSession(d, s, sid))) })}</p>}
            </div>
          );
        })}
        <div className="field field--top"><Icon name="notebook-pen" /><div className="field__body"><label htmlFor="repHw">{t('tr.rep.homework')}</label>
          <textarea id="repHw" rows="2" placeholder={t('tr.rep.homeworkPh')} value={homework} onChange={(e) => setHomework(e.target.value)} /></div></div>
        <div className="field field--top"><Icon name="pen-line" /><div className="field__body"><label htmlFor="repNotes">{t('tr.rep.notes')}</label>
          <textarea id="repNotes" rows="2" value={notes} onChange={(e) => setNotes(e.target.value)} /></div></div>
        <label className="dash-check" style={{ margin: 0 }}><input type="checkbox" checked={send} onChange={(e) => setSend(e.target.checked)} /> <span>{t('tr.rep.send')}</span></label>
        <div className="gr-quote"><span className="muted">{t('tr.rep.earned')}</span><b>{f.money(earned)}</b></div>
        {viaApp.length > 0 && <p className="muted" style={{ fontSize: '.78rem', margin: 0 }}><Icon name="info" size="xs" /> {t('tr.rep.viaApp', { pets: viaApp.map((sid) => d.students[sid]?.pet).filter(Boolean).join(', ') })}</p>}
      </div>
      <div className="dash-modal__foot">
        <button type="button" className="btn btn--line btn--sm" data-close>{t('dash.cancel')}</button>
        <button type="submit" className="btn btn--primary btn--sm"><Icon name="check" size="sm" /> {t('tr.rep.save')}</button>
      </div>
    </Modal>
  );
}

/* A new student (a dog the owner booked by phone, at the park, …): dog, owner, contact, course and goals.
   state: { back?: { date, time, program } } — when opened from "New session", the session dialog comes back with the dog chosen;
   state: { program } — opened from a course track: that course is picked (or the individual request);
   state: { student: id } — a dog I already have: only "what" (one of my courses or an individual request) → added to its courses */
// no photo yet: a neutral tile with a dog, not a stock photo of someone else's dog
const DOG_PH = 'data:image/svg+xml,' + encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100"><rect width="100" height="100" fill="#2a2f2a"/><text x="50" y="66" font-size="48" text-anchor="middle">🐶</text></svg>');
export function StudentModal({ state }) {
  const f = useFmt();
  const d = useDash();
  const { t } = f;
  const open = !!state;
  const pc = f.currency;
  const existing = state?.student && d.students[state.student] ? state.student : null; // enrolling a dog I already have
  const dog = existing ? d.students[existing] : null;
  const courses = Object.entries(d.programs).filter(([, p]) => p.on && !p.builtin).map(([k]) => k);
  const running = (k) => !!(dog && courseFor(d, dog, k)); // that course is already going for this dog
  const firstPrivate = courses.find((k) => d.programs[k].kind === 'private');
  // a sensible price per session to start from: the first private course's price ÷ its sessions
  const suggest = () => {
    const v = firstPrivate && d.programList?.[firstPrivate];
    if (!v) return '';
    const per = (Number(priceIn(v.price, v.cur || 'EUR', pc)) || 0) / Math.max(1, Number(v.sessions) || 1);
    return String(pc === 'UAH' ? Math.round(per) : Math.round(per));
  };
  const empty = { pet: '', breed: '', age: '', owner: '', phone: '', program: '', goals: '', img: '' };
  const [s, setS] = useState(empty);
  const [mode, setMode] = useState('plan'); // plan = the owner's own request · course = one of my courses
  const [focus, setFocus] = useState([]);
  const [own, setOwn] = useState('');
  const [count, setCount] = useState(5);
  const [min, setMin] = useState(60);
  const [price, setPrice] = useState('');
  const [payMode, setPayMode] = useState('package'); // package = all up front · session = each session
  const [paidUp, setPaidUp] = useState(''); // '' = not yet, else the method
  const [err, setErr] = useState('');
  const [grp, setGrp] = useState(''); // a group course: the group (groupId) the dog joins
  // the groups of a group course still running: first session ahead, weekday and time, who is in it, places left
  const groupsOf = (k) => {
    const cap = Math.max(1, Number(d.programs[k]?.capacity) || 1);
    const by = {};
    d.sessions.filter((x) => x.groupId && x.program === k && x.status === 'booked').forEach((x) => { (by[x.groupId] = by[x.groupId] || []).push(x); });
    return Object.entries(by).map(([gid, list]) => {
      const ses = list.sort((a, b) => a.start - b.start);
      const dogs = ses[0].students;
      return { gid, start: ses[0].start, n: ses.length, dogs, cap, free: cap - dogs.length, has: !!existing && dogs.includes(existing) };
    }).sort((a, b) => a.start - b.start);
  };
  const isGroupCourse = mode === 'course' && d.programs[s.program]?.kind === 'group';
  const groups = isGroupCourse ? groupsOf(s.program) : [];
  const firstFree = (k) => groupsOf(k).find((g) => g.free > 0 && !g.has)?.gid || '';
  const petRef = useRef(), ownerRef = useRef(), ageRef = useRef();
  const phoneRef = useRef();
  const focusRef = useRef();
  useEffect(() => {
    if (!open) return;
    const free = courses.filter((k) => !(dog && courseFor(d, dog, k)));
    const want = state.program && state.program !== PLAN && courses.includes(state.program) && !running(state.program) ? state.program : null; // 'Enrol a dog' on a course's track
    const prog0 = want || (state.back?.program && !d.programs[state.back.program]?.builtin ? state.back.program : (dog ? free[0] : firstPrivate || courses[0]) || '');
    setS({ ...empty, program: prog0 }); setGrp(d.programs[prog0]?.kind === 'group' ? firstFree(prog0) : '');
    setMode(want ? 'course' : state.program === PLAN ? 'plan' : dog && free.length ? 'course' : 'plan'); setFocus([]); setOwn(''); setCount(5); setMin(60); setPrice(suggest()); setPayMode('package'); setPaidUp(''); setErr('');
  }, [open]); // eslint-disable-line react-hooks/exhaustive-deps
  const set = (k) => (e) => { setS((x) => ({ ...x, [k]: e.target.value })); setErr(''); };
  const toggle = (k) => { setFocus((x) => (x.includes(k) ? x.filter((y) => y !== k) : [...x, k])); setErr(''); };
  function addOwn() {
    const v = own.trim().replace(/\s+/g, ' ');
    if (!v) return;
    const k = 'c:' + v.charAt(0).toUpperCase() + v.slice(1);
    if (!focus.some((x) => x.toLowerCase() === k.toLowerCase())) setFocus((x) => [...x, k]);
    setOwn(''); setErr('');
  }

  async function onPhoto(e) {
    const [url] = await readImages(e.target.files, 1, 600);
    if (url) setS((x) => ({ ...x, img: url }));
    e.target.value = '';
  }
  function save(thenBook) {
    if (existing) { enrolExisting(thenBook); return; }
    if (!s.pet.trim()) { flagError(petRef.current); petRef.current.querySelector('input').focus(); setErr(t('tr.sm.needPet')); return; }
    if (s.age !== '' && s.age != null && !(Number(s.age) >= 0 && Number(s.age) <= 25)) { flagError(ageRef.current); ageRef.current.querySelector('input').focus(); setErr(t('val.age')); return; }
    if (!s.owner.trim()) { flagError(ownerRef.current); ownerRef.current.querySelector('input').focus(); setErr(t('val.ownerName')); return; }
    if (!isPhone(s.phone)) { flagError(phoneRef.current); phoneRef.current.querySelector('input').focus(); setErr(t('val.phone')); return; }
    if (mode === 'plan' && !focus.length) { flagError(focusRef.current); setErr(t('tr.sm.needFocus')); return; }
    const g = isGroupCourse ? groups.find((x) => x.gid === grp && x.free > 0) : null;
    if (isGroupCourse && !g) { setErr(t(groups.some((x) => x.free > 0) ? 'tr.sm.pickGroup' : 'tr.sm.noSeats')); return; }
    const amount = Math.max(0, Number(price) || 0);
    const plan = mode === 'plan' ? { sessions: Math.max(1, Number(count) || 1), min, amount, cur: pc, price: toEur(amount, pc), pay: payMode } : null;
    const paidNow = plan && payMode === 'package' && paidUp ? { amount: Math.round(plan.price * plan.sessions * 100) / 100, method: paidUp } : null;
    // a group course: the dog is added without a course and joins the group (which enrols it on the course)
    const id = d.addStudent({ ...s, pet: s.pet.trim(), breed: s.breed.trim(), owner: s.owner.trim() || '—', phone: s.phone.trim(), goals: s.goals.trim(), img: s.img || initialsAvatar(s.pet.trim(), ''),
      plan, focus: mode === 'plan' ? focus : [], program: mode === 'plan' ? PLAN : g ? '' : s.program, paidNow });
    if (g) { d.setGroupDogs(g.gid, [...g.dogs, id], { names: { [id]: s.pet.trim() } }); d.closeModal(); return; }
    if (thenBook || state.back) d.openSession({ preset: { ...(state.back || {}), program: mode === 'plan' ? PLAN : s.program, student: id } });
    else d.closeModal();
  }
  const total = (Number(price) || 0) * (Number(count) || 0);
  // a dog I already have: add the course / the individual request to its list (nothing else changes)
  function enrolExisting(thenBook) {
    if (mode === 'plan' && !focus.length) { flagError(focusRef.current); setErr(t('tr.sm.needFocus')); return; }
    if (mode === 'course' && (!s.program || running(s.program))) { setErr(t('tr.crs.pick')); return; }
    if (isGroupCourse) {
      // a group course: join a group with a free place (that enrols the dog on the course too)
      const g = groups.find((x) => x.gid === grp && x.free > 0 && !x.has);
      if (!g) { setErr(t(groups.some((x) => x.free > 0 && !x.has) ? 'tr.sm.pickGroup' : 'tr.sm.noSeats')); return; }
      if (d.setGroupDogs(g.gid, [...g.dogs, existing]) !== false) d.closeModal();
      return;
    }
    let program = s.program;
    if (mode === 'plan') {
      const amount = Math.max(0, Number(price) || 0);
      const plan = { sessions: Math.max(1, Number(count) || 1), min, amount, cur: pc, price: toEur(amount, pc), pay: payMode };
      const paidNow = payMode === 'package' && paidUp ? { amount: Math.round(plan.price * plan.sessions * 100) / 100, method: paidUp } : null;
      d.addPlan(existing, { plan, focus, paidNow });
      program = PLAN;
    } else if (!d.enroll(existing, program)) return;
    if (thenBook) d.openSession({ preset: { program, student: existing } });
    else d.closeModal();
  }

  return (
    <Modal open={open} onClose={d.closeModal} labelledBy="smTitle" panelAs="form" panelProps={{ noValidate: true, onSubmit: (e) => { e.preventDefault(); save(false); } }}>
      <div className="dash-modal__head">
        <h2 id="smTitle">{dog ? t('tr.crs.addTitle', { pet: dog.pet }) : t('tr.sm.title')}</h2>
        <button type="button" className="icon-btn icon-btn--plain" data-close aria-label={t('dash.close')}><Icon name="x" /></button>
      </div>
      <div className="dash-modal__body">
        {!dog && (<>
        <div className="tr-sm__photo">
          <img src={s.img || DOG_PH} alt="" />
          <label className="btn btn--soft btn--xs" style={{ cursor: 'pointer' }}>
            <Icon name="camera" size="xs" /> {t(s.img ? 'tr.sm.photoChange' : 'tr.sm.photo')}
            <input type="file" accept="image/*" hidden onChange={onPhoto} />
          </label>
        </div>
        <div className="dash-grid-2">
          <div className="field" ref={petRef}><Icon name="paw-print" /><div className="field__body"><label htmlFor="smPet">{t('tr.sm.pet')} *</label>
            <input id="smPet" value={s.pet} onChange={(e) => { set('pet')(e); petRef.current.classList.remove('is-error'); }} autoComplete="off" /></div></div>
          <div className="field"><Icon name="dna" /><div className="field__body"><label htmlFor="smBreed">{t('gr.appt.breed')}</label>
            <input id="smBreed" value={s.breed} onChange={set('breed')} /></div></div>
          <div className="field" ref={ageRef}><Icon name="cake" /><div className="field__body"><label htmlFor="smAge">{t('tr.sm.age')}</label>
            <input id="smAge" type="number" min="0" max="25" step="0.5" value={s.age} onChange={set('age')} /></div></div>
          <div className="field" ref={ownerRef}><Icon name="user" /><div className="field__body"><label htmlFor="smOwner">{t('gr.appt.owner')} *</label>
            <input id="smOwner" value={s.owner} onChange={(e) => { set('owner')(e); ownerRef.current.classList.remove('is-error'); setErr(''); }} /></div></div>
          <div className="field" ref={phoneRef}><Icon name="phone" /><div className="field__body"><label htmlFor="smPhone">{t('gr.appt.phone')} *</label>
            <input id="smPhone" type="tel" inputMode="tel" autoComplete="off" placeholder="+358 40 123 4567" value={s.phone}
              onChange={(e) => { set('phone')({ target: { value: phoneInput(e.target.value) } }); phoneRef.current.classList.remove('is-error'); }} /></div></div>
        </div>
        </>)}
        {dog && (
          <div className="tr-sm__dog">
            <img src={dog.img} alt="" />
            <span><b>{dog.pet}</b><small>{activeCourses(d, dog).length ? t('tr.crs.nowOn', { list: activeCourses(d, dog).map((c) => d.progName(c.program)).join(', ') }) : t('tr.stu.noCourse')}</small></span>
          </div>
        )}

        <div>
          <p className="dash-label">{t('tr.sm.what')}</p>
          <div className="gr-seg" role="group">
            <button type="button" aria-pressed={mode === 'plan'} onClick={() => { setMode('plan'); setErr(''); }}>{t('tr.sm.mode.plan')}</button>
            <button type="button" aria-pressed={mode === 'course'} disabled={!courses.length || (dog && courses.every(running))} onClick={() => { setMode('course'); setErr(''); }}>{t('tr.sm.mode.course')}</button>
          </div>
        </div>

        {mode === 'plan' ? (
          <>
            <div ref={focusRef}>
              <p className="dash-label">{t('tr.sm.focus')}</p>
              <p className="muted" style={{ fontSize: '.78rem', margin: '-.2rem 0 .5rem' }}>{t('tr.sm.focusHint')}</p>
              <div className="dash-chips">
                {SKILLS.map((k) => <button key={k} type="button" className="chip chip--sm" aria-pressed={focus.includes(k)} onClick={() => toggle(k)}>{t('tr.skill.' + k)}</button>)}
                {focus.filter((k) => k.startsWith('c:')).map((k) => (
                  <button key={k} type="button" className="chip chip--sm" aria-pressed="true" onClick={() => toggle(k)} title={t('dash.close')}>{skillLabel(t, k)} <Icon name="x" size="xs" /></button>
                ))}
              </div>
              <div className="tr-own">
                <input value={own} placeholder={t('tr.sm.ownPh')} aria-label={t('tr.sm.ownPh')} onChange={(e) => setOwn(e.target.value)}
                  onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); addOwn(); } }} maxLength={60} />
                <button type="button" className="btn btn--soft btn--xs" disabled={!own.trim()} onClick={addOwn}><Icon name="plus" size="xs" /> {t('tr.sm.addItem')}</button>
              </div>
            </div>
            <div className="tr-plan-row">
              <div>
                <p className="dash-label">{t('tr.sm.count')}</p>
                <div className="tr-stepper">
                  <button type="button" aria-label="−" disabled={count <= 1} onClick={() => setCount(count - 1)}><Icon name="minus" size="xs" /></button>
                  <b>{count}</b>
                  <button type="button" aria-label="+" disabled={count >= 30} onClick={() => setCount(count + 1)}><Icon name="plus" size="xs" /></button>
                </div>
              </div>
              <div>
                <p className="dash-label">{t('tr.sm.min')}</p>
                <div className="dash-chips">{[45, 60, 90].map((m) => <button key={m} type="button" className="chip chip--sm" aria-pressed={min === m} onClick={() => setMin(m)}>{t('gr.min', { n: m })}</button>)}</div>
              </div>
              <div className="field" style={{ minWidth: '9rem' }}><Icon name="wallet" /><div className="field__body"><label htmlFor="smPrice">{t('tr.sm.price')}, {curSymbol(pc)}</label>
                <input id="smPrice" type="number" min="0" step="any" value={price} onChange={(e) => setPrice(e.target.value)} /></div></div>
            </div>
            <div className="gr-quote">
              <span className="muted">{t('tr.sm.totalL', { n: count })}</span>
              <b>{f.money(toEur(total, pc))}</b>
            </div>
            <div>
              <p className="dash-label">{t('tr.sm.pay')}</p>
              <div className="gr-seg" role="group" aria-label={t('tr.sm.pay')}>
                <button type="button" aria-pressed={payMode === 'package'} onClick={() => setPayMode('package')}>{t('tr.sm.pay.package')}</button>
                <button type="button" aria-pressed={payMode === 'session'} onClick={() => { setPayMode('session'); setPaidUp(''); }}>{t('tr.sm.pay.session')}</button>
              </div>
              {payMode === 'package' && (
                <div className="tr-paynow" style={{ marginTop: '.6rem' }}>
                  <label className="dash-check" style={{ margin: 0 }}><input id="smPaidUp" type="checkbox" checked={!!paidUp} onChange={(e) => setPaidUp(e.target.checked ? 'cash' : '')} /> <span>{t('tr.sm.payNow')} · <b>{f.money(toEur(total, pc))}</b></span></label>
                  {paidUp && <PayMethods t={t} value={paidUp} onChange={setPaidUp} />}
                </div>
              )}
              <p className="muted" style={{ fontSize: '.75rem', marginTop: '.4rem' }}>{t('tr.sm.payHint')}</p>
            </div>
          </>
        ) : (
          <div>
            <p className="dash-label">{t('tr.sm.course')}</p>
            <div className="dash-chips">
              {courses.map((k) => (
                <button key={k} type="button" className="chip" aria-pressed={s.program === k} disabled={running(k)} title={running(k) ? t('tr.crs.running') : undefined}
                  onClick={() => { setS((x) => ({ ...x, program: k })); setGrp(d.programs[k].kind === 'group' ? firstFree(k) : ''); setErr(''); }}>
                  <Icon name={d.programs[k].kind === 'group' ? 'users' : 'user'} size="xs" /> {d.progName(k)} <span className="muted" style={{ fontWeight: 400 }}>· {running(k) ? t('tr.crs.running') : d.programs[k].sessions}</span>
                </button>
              ))}
            </div>
            {/* a group course: the dog joins one of its groups — only one with a free place */}
            {isGroupCourse && (
              <div style={{ marginTop: '.9rem' }}>
                <p className="dash-label">{t('tr.sm.group')}</p>
                {groups.length > 0 && (
                  <div className="tr-grpick" role="radiogroup" aria-label={t('tr.sm.group')}>
                    {groups.map((g) => {
                      const off = g.free <= 0 || g.has;
                      const wd = new Intl.DateTimeFormat(f.locale, { weekday: 'long' }).format(g.start);
                      return (
                        <button key={g.gid} type="button" role="radio" aria-checked={grp === g.gid} disabled={off} className="tr-grpick__row"
                          onClick={() => { setGrp(g.gid); setErr(''); }}>
                          <span className="tr-grpick__dot" aria-hidden="true" />
                          <span className="tr-grpick__txt"><b>{t('tr.grp.when', { day: wd.charAt(0).toUpperCase() + wd.slice(1), time: hhmm(g.start) })}</b>
                            <small>{t('tr.sm.groupFrom', { date: f.shortDate(ymd(g.start)), n: g.n })}</small></span>
                          <span className={`pill ${off ? 'pill--amber' : 'pill--muted'}`}>
                            {g.has ? t('tr.sm.groupIn') : g.free <= 0 ? t('tr.sm.groupFull') : <><Icon name="paw-print" size="xs" /> {g.dogs.length}/{g.cap}</>}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                )}
                {!groups.some((g) => g.free > 0 && !g.has) && (
                  <div className="tr-enroll-note" style={{ display: 'flex', alignItems: 'center', gap: '.6rem', flexWrap: 'wrap' }}>
                    <Icon name="users" size="xs" /> <span style={{ flex: 1, minWidth: '12rem' }}>{t(groups.length ? 'tr.sm.noSeats' : 'tr.sm.noGroups')}</span>
                    <button type="button" className="btn btn--soft btn--xs" onClick={() => d.openSession({ preset: { program: s.program, groupOnly: true } })}><Icon name="plus" size="xs" /> {t('tr.grp.new')}</button>
                  </div>
                )}
              </div>
            )}
          </div>
        )}
        {!dog && <div className="field field--top"><Icon name="heart" /><div className="field__body"><label htmlFor="smGoals">{t('tr.sm.goals')}</label>
          <textarea id="smGoals" rows="2" value={s.goals} placeholder={t('tr.sm.goalsPh')} onChange={set('goals')} /></div></div>}
        {err && <p className="field-err" role="alert">{err}</p>}
      </div>
      <div className="dash-modal__foot tr-sm__foot">
        <button type="button" className="btn btn--line btn--sm" data-close>{t('dash.cancel')}</button>
        {/* a group course has its dates already: joining the group is the booking */}
        {isGroupCourse ? (
          <button type="submit" className="btn btn--primary btn--sm" disabled={!groups.some((g) => g.free > 0 && !g.has)}><Icon name="users" size="sm" /> {t('tr.sm.joinGroup')}</button>
        ) : (<>
          {!state?.back && <button type="submit" className="btn btn--soft btn--sm"><Icon name="check" size="sm" /> {t(dog ? 'tr.crs.save' : 'tr.sm.save')}</button>}
          <button type="button" className="btn btn--primary btn--sm" onClick={() => save(true)}><Icon name="calendar-plus" size="sm" /> {t(dog ? 'tr.crs.saveBook' : 'tr.sm.saveBook')}</button>
        </>)}
      </div>
    </Modal>
  );
}

/* The dog(s) of a session: the picked ones as chips, the rest found by typing (name, breed, owner, phone) —
   with many students a row of every dog was too long. ↑ ↓ Enter, Esc closes. */
function DogPicker({ pool, picked, group, onToggle, onAdd }) {
  const { t } = useFmt();
  const [q, setQ] = useState('');
  const [open, setOpen] = useState(false);
  const [hi, setHi] = useState(0);
  const boxRef = useRef(null);
  const norm = (x) => String(x || '').toLowerCase();
  const needle = norm(q.trim());
  const all = Object.entries(pool).filter(([id]) => group ? !picked.includes(id) : true).sort((a, b) => a[1].pet.localeCompare(b[1].pet));
  const list = !needle ? all : all.filter(([, s]) => [s.pet, s.breed, ownerOf(s.owner).name].map(norm).join(' ').includes(needle) || phoneHit(s.phone, q));
  useEffect(() => {
    if (!open) return undefined;
    const off = (e) => { if (!boxRef.current?.contains(e.target)) { setOpen(false); setQ(''); } };
    document.addEventListener('mousedown', off);
    return () => document.removeEventListener('mousedown', off);
  }, [open]);
  const pick = (id) => { onToggle(id); setQ(''); setOpen(group); setHi(0); };
  function onKey(e) {
    if (e.key === 'ArrowDown') { e.preventDefault(); setOpen(true); setHi((i) => Math.min(i + 1, list.length - 1)); }
    else if (e.key === 'ArrowUp') { e.preventDefault(); setHi((i) => Math.max(i - 1, 0)); }
    else if (e.key === 'Enter' && open && list[hi]) { e.preventDefault(); pick(list[hi][0]); }
    else if (e.key === 'Escape' && open) { e.stopPropagation(); setOpen(false); setQ(''); }
  }
  const chosen = picked.map((id) => [id, pool[id]]).filter(([, s]) => s);
  return (
    <div className="tr-dogpick">
      {chosen.length > 0 && (
        <div className="dash-chips">
          {chosen.map(([id, s]) => (
            <button key={id} type="button" className="chip" aria-pressed="true" onClick={() => (group ? onToggle(id) : setOpen(true))} title={group ? t('tr.ses.removeDog') : t('tr.ses.changeDog')}>
              <img src={s.img} alt="" /> {s.pet} <span className="muted" style={{ fontWeight: 400 }}>· {ownerOf(s.owner).name}</span>
              {group && <Icon name="x" size="xs" />}
            </button>
          ))}
        </div>
      )}
      <div className="gr-pick" ref={boxRef}>
        <div className="field"><Icon name="search" /><div className="field__body">
          <label htmlFor="sesDog">{chosen.length && !group ? t('tr.ses.changeDog') : t('tr.ses.findDog')}</label>
          <input id="sesDog" role="combobox" aria-expanded={open} aria-controls="sesDogList" aria-autocomplete="list" autoComplete="off"
            placeholder={t('tr.stu.search')} value={q}
            onFocus={() => { setOpen(true); setHi(0); }} onChange={(e) => { setQ(e.target.value); setOpen(true); setHi(0); }} onKeyDown={onKey} />
        </div></div>
        {open && (
          <ul className="gr-pick__list" id="sesDogList" role="listbox">
            {list.slice(0, 8).map(([id, s], i) => (
              <li key={id} role="option" aria-selected={i === hi}>
                <button type="button" onMouseEnter={() => setHi(i)} onMouseDown={(e) => { e.preventDefault(); pick(id); }}>
                  <img src={s.img} alt="" />
                  <span><b>{s.pet}</b><small>{[ownerOf(s.owner).name, s.breed, phoneHit(s.phone, q) && s.phone].filter(Boolean).join(' · ')}</small></span>
                  {picked.includes(id) && <Icon name="check" size="sm" />}
                </button>
              </li>
            ))}
            {!list.length && <li className="gr-pick__none">{t('gr.appt.noMatch')}</li>}
            {list.length > 8 && <li className="gr-pick__none">{t('gr.appt.moreMatches', { n: list.length - 8 })}</li>}
          </ul>
        )}
      </div>
      {onAdd && <button type="button" className="chip chip--add" onClick={onAdd}><Icon name="plus" size="xs" /> {t('tr.sm.chip')}</button>}
    </div>
  );
}

/* A private session the owner did not keep — state: { id, mode }.
   mode 'cancel': who cancels — me (always free) or the owner (free until freeCancelHours before, later lateCancelShare of the price);
   mode 'noShow': no word and no dog — the session is used up at the full price.
   The owner's sudden illness / accident (Finnish consumer law) → no fee, the session simply goes. The terms are the market's,
   the same as for PetPals bookings. */
export function MissModal({ state }) {
  const f = useFmt();
  const d = useDash();
  const { t } = f;
  const s = state ? d.sessions.find((x) => x.id === state.id) : null;
  const [who, setWho] = useState('owner');
  const [excused, setExcused] = useState(false);
  const [send, setSend] = useState(true);
  useEffect(() => { setWho('owner'); setExcused(false); setSend(true); }, [state?.id, state?.mode]);
  if (!s) return <Modal open={false} onClose={d.closeModal} labelledBy="missTitle"><span id="missTitle" /></Modal>;
  const rules = marketOf();
  const sid = s.students[0];
  const st = d.students[sid];
  const c = courseOfSession(d, s, sid);
  const per = c?.plan ? Number(c.plan.price) || 0 : Number(s.price) || 0;
  const hoursLeft = (s.start - Date.now()) / 3600e3;
  const noShow = state.mode === 'noShow';
  const late = !noShow && who === 'owner' && hoursLeft < rules.freeCancelHours;
  const charged = (noShow || late) && !excused;
  const fee = Math.round(per * (noShow ? 1 : rules.lateCancelShare) * 100) / 100;
  const market = String(sid).startsWith('m-');
  const offline = st && d.isOffline(st.owner);
  // where the money goes: a package paid up front, an individual request paid per session, a client paying me directly
  const where = !charged ? null : market && noShow ? t('tr.miss.where.market')
    : c?.plan ? (noShow ? (c.plan.pay === 'package' ? t('tr.miss.where.pkg') : t('tr.miss.where.debt')) : t('tr.miss.where.debt'))
    : t('tr.miss.where.income');
  function confirm() {
    if (!noShow && who === 'me') d.cancelSession(s);
    else d.markMissed(s, { kind: noShow ? 'noShow' : 'late', excused, send: send && !offline });
    d.closeModal();
  }
  return (
    <Modal open onClose={d.closeModal} labelledBy="missTitle">
      <div className="dash-modal__head">
        <h2 id="missTitle">{t(noShow ? 'tr.miss.noShowT' : 'tr.ses.cancel')}{st ? ` · ${st.pet}` : ''}</h2>
        <button type="button" className="icon-btn icon-btn--plain" data-close aria-label={t('dash.close')}><Icon name="x" /></button>
      </div>
      <div className="dash-modal__body">
        <p className="muted" style={{ fontSize: '.85rem' }}>{capFirstLocal(new Intl.DateTimeFormat(f.locale, { weekday: 'long', day: 'numeric', month: 'long' }).format(s.start))}, {hhmm(s.start)} · {d.progName(s.program)}</p>
        {!noShow && (
          <div>
            <p className="dash-label">{t('tr.miss.who')}</p>
            <div className="gr-seg" role="group" aria-label={t('tr.miss.who')}>
              <button type="button" aria-pressed={who === 'owner'} onClick={() => setWho('owner')}>{t('tr.miss.who.owner')}</button>
              <button type="button" aria-pressed={who === 'me'} onClick={() => setWho('me')}>{t('tr.miss.who.me')}</button>
            </div>
          </div>
        )}
        <div className={`tr-miss-terms${charged ? ' is-fee' : ''}`}>
          <Icon name={charged ? 'alert-circle' : 'shield-check'} size="sm" />
          <div>
            <b>{noShow ? (excused ? t('tr.miss.free') : t('tr.miss.noShowFee', { fee: f.money(fee) }))
              : who === 'me' ? t('tr.miss.byMe') : late ? (excused ? t('tr.miss.free') : t('tr.miss.lateFee', { fee: f.money(fee), pct: Math.round(rules.lateCancelShare * 100) }))
              : t('tr.miss.inTime', { h: rules.freeCancelHours })}</b>
            <p>{noShow ? (excused ? t('tr.miss.excusedLead') : t('tr.miss.noShowLead')) : who === 'me' ? t('tr.miss.byMeLead') : late ? (excused ? t('tr.miss.excusedLead') : t('tr.miss.lateLead', { h: rules.freeCancelHours })) : t('tr.miss.inTimeLead')}</p>
            {where && <p>{where}</p>}
          </div>
        </div>
        {(noShow || late) && (
          <label className="dash-check" style={{ margin: 0 }}><input type="checkbox" checked={excused} onChange={(e) => setExcused(e.target.checked)} /> <span>{t('tr.miss.excuse')}</span></label>
        )}
        {!offline && !(who === 'me' && !noShow) && (
          <label className="dash-check" style={{ margin: 0 }}><input type="checkbox" checked={send} onChange={(e) => setSend(e.target.checked)} /> <span>{t('tr.miss.send')}</span></label>
        )}
        <p className="muted" style={{ fontSize: '.75rem' }}>{t('tr.miss.rules', { h: rules.freeCancelHours, pct: Math.round(rules.lateCancelShare * 100) })}</p>
      </div>
      <div className="dash-modal__foot">
        <button type="button" className="btn btn--line btn--sm" data-close>{t('dash.cancel')}</button>
        <button type="button" className="btn btn--danger btn--sm" onClick={confirm}><Icon name={noShow ? 'user-x' : 'calendar-x'} size="sm" /> {t(noShow ? 'tr.miss.noShowYes' : 'tr.miss.cancelYes')}</button>
      </div>
    </Modal>
  );
}
const capFirstLocal = (x) => x.charAt(0).toUpperCase() + x.slice(1);
