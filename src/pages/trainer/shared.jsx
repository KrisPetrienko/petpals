/* Trainer helpers: skill dots, session card (status flow + attendance), session overlap check. */
import Icon from '../../components/Icon.jsx';
import { ymd } from '../../lib/utils.js';
import { useDash, useFmt } from '../dashboard/shared.jsx';
import { hhmm, mapsUrl, ownerOf, capFirst } from '../provider/shared.jsx';
import { PLACE_ADDR, SKILLS } from './data.js';
import { MoreMenu } from '../groomer/shared.jsx';
import VisitPanel, { useWhenHint } from '../provider/VisitPanel.jsx';

export const overlaps = (a, b) => a.start < b.end && b.start < a.end;

/* Individual request (a walk-in client): a course on the built-in programme PLAN with its own
   plan { sessions, min, price, amount, cur, pay }; focus = the commands / habits the owner asked for (SKILLS keys or 'c:<own text>') */
export const PLAN = 'custom';
export const focusOf = (s) => (s?.focus?.length ? s.focus : SKILLS);
export const skillLabel = (t, k) => (String(k).startsWith('c:') ? k.slice(2) : t('tr.skill.' + k));

/* ---------- A dog's courses ----------
   A dog can be on several courses at once and take a course again; each one keeps its own count:
   s.courses = [{ id, program, done, plan? (PLAN only), startedAt, completedAt?, payments: [{ date, amount (EUR), method }] }].
   A session counts for one course of each of its dogs (session.courses = { [dogId]: courseId }). */
export const coursesOf = (s) => s?.courses || [];
export const courseTotal = (d, c) => (c?.plan ? c.plan.sessions : d.programs[c?.program]?.sessions || 0);
export const courseDone = (d, c) => !!c?.completedAt || (courseTotal(d, c) > 0 && (c?.done || 0) >= courseTotal(d, c));
export const activeCourses = (d, s) => coursesOf(s).filter((c) => !courseDone(d, c));
/** the dog's running course of this programme (null = not on it now) */
export const courseFor = (d, s, program) => activeCourses(d, s).find((c) => c.program === program) || null;
/** the course a session counts for, for one of its dogs: the one it was booked for, else the running one of its programme */
export const courseOfSession = (d, ses, sid) => {
  const st = d.students[sid];
  // an empty link (a one-off, or the course was removed): no course — not «lesson N» of another one on that programme
  if (ses?.courses && sid in ses.courses && !ses.courses[sid]) return null;
  return coursesOf(st).find((c) => c.id === ses?.courses?.[sid]) || courseFor(d, st, ses?.program);
};
/** where a dog is in the list: archive · active (a course running, or none yet) · done (every course finished) */
export const groupOfStudent = (d, s) => (s.archivedAt ? 'archive' : coursesOf(s).length && !activeCourses(d, s).length ? 'done' : 'active');
export const newCourseId = () => 'c' + Date.now().toString(36) + Math.random().toString(36).slice(2, 5);
/** Dogs saved before courses were a list: { program, done, plan, completedAt, payments } → one course */
export function migrateStudent(s) {
  if (!s || s.courses) return s;
  const { program, done, plan, completedAt, payments, ...rest } = s;
  const has = (program && program !== PLAN) || plan;
  return { ...rest, courses: has ? [{ id: 'c1', program: plan ? PLAN : program, done: done || 0, ...(plan ? { plan } : {}),
    ...(completedAt ? { completedAt } : {}), payments: payments || [], startedAt: null }] : [] };
}

/* Payments of an individual request (the client has no PetPals account and pays me directly):
   plan.pay 'package' = the whole package up front · 'session' = each session */
export const PAY_METHODS = ['cash', 'card', 'mobilepay', 'transfer'];
export const paidOf = (c) => (c?.payments || []).reduce((n, p) => n + (Number(p.amount) || 0), 0);
export const owedOf = (c) => {
  const pl = c?.plan;
  if (!pl) return 0;
  const per = Number(pl.price) || 0;
  // + late-cancel fees (c.fees: [{ date, amount, kind }]) — a no-show needs none: its session is simply used up
  const fees = (c.fees || []).reduce((n, x) => n + (Number(x.amount) || 0), 0);
  return Math.round((per * (pl.pay === 'package' ? pl.sessions : Math.max(c.done || 0, 0)) + fees) * 100) / 100;
};
/** a session that did not happen through the owner: a no-show or a late cancel (kept for disputes, shown crossed out) */
export const MISSED = ['noShow', 'lateCancel'];
export const isMissed = (s) => MISSED.includes(s?.status);
/** the crossed-out session's line: a no-show (used up / its fee) or a late cancel with its fee */
export const missText = (t, f, s) => (s.status === 'noShow'
  ? (s.miss?.pkg ? t('tr.miss.line.noShowPkg') : t('tr.miss.line.noShow', { fee: f.money(s.miss?.fee || 0) }))
  : t('tr.miss.line.late', { fee: f.money(s.miss?.fee || 0) }));
export const dueOf = (c) => Math.max(0, Math.round((owedOf(c) - paidOf(c)) * 100) / 100);
/** what a dog's owner still owes me, over all its individual requests */
export const dueOfStudent = (s) => Math.round(coursesOf(s).reduce((n, c) => n + dueOf(c), 0) * 100) / 100;
export const minOf = (d, program, student) => (program === PLAN ? courseFor(d, student, PLAN)?.plan?.min || 60 : d.programs[program]?.min || 60);

/* 0–5 dots; clickable when onChange is given */
export function SkillDots({ value, onChange, label }) {
  return (
    <span className="tr-dots" role={onChange ? 'radiogroup' : 'img'} aria-label={`${label}: ${value}/5`}>
      {[1, 2, 3, 4, 5].map((i) => (onChange ? (
        <button key={i} type="button" role="radio" aria-checked={value === i} aria-label={`${label} ${i}`} className={i <= value ? 'is-on' : ''}
          onClick={() => onChange(value === i ? i - 1 : i)} />
      ) : <i key={i} className={i <= value ? 'is-on' : ''} />))}
    </span>
  );
}

/* One session with its actions. layout: 'row' (timeline) | 'panel' (schedule details) */
export function SessionCard({ s, layout = 'row' }) {
  const f = useFmt();
  const d = useDash();
  const { t } = f;
  const prog = d.programs[s.program];
  const dogs = s.students.map((id) => ({ id, ...d.students[id] })).filter((x) => x.pet);
  const isToday = ymd(s.start) === ymd(new Date());
  const mins = Math.round((s.end - s.start) / 60e3);
  const first = dogs[0];
  const addr = s.location === 'home' ? (first ? `${ownerOf(first.owner).name}` : '') : PLACE_ADDR[s.location];
  const present = dogs.filter((x) => s.attendance[x.id] !== false).length;
  // «Не пришла»: a private session whose start has come (it can't be a no-show before)
  const canNoShow = s.kind !== 'group' && dogs.length > 0 && s.status === 'booked' && s.start <= new Date(); // once started, the client came

  return (
    <div className={`pro-job gr-appt${s.status === 'done' || isMissed(s) ? ' pro-job--done' : ''}${s.status === 'inProgress' ? ' pro-job--now' : ''}`}>
      {s.kind === 'group'
        ? <span className="tr-avatars">{dogs.slice(0, 3).map((x) => <img key={x.id} src={x.img} alt="" />)}</span>
        : <img src={first?.img} alt="" />}
      <div className="pro-job__body">
        <p className="pro-job__title">
          {s.kind === 'group' ? d.progName(s.program) : `${first?.pet} · ${d.progName(s.program)}`}
          <span className={`pill tr-kind tr-kind--${s.kind}`}><Icon name={s.kind === 'group' ? 'users' : 'user'} size="xs" />{t('tr.kind.' + s.kind)}</span>
          <span className={`pill ${s.status === 'inProgress' ? 'pill--accent' : s.status === 'done' ? 'pill--primary' : isMissed(s) ? 'pill--red' : 'pill--muted'}`} style={{ fontSize: '.65rem' }}>{t('tr.st.' + s.status)}</span>
        </p>
        <p className="pro-meta">
          <span><Icon name="clock" size="xs" />{!isToday && `${f.shortDate(ymd(s.start))}, `}{hhmm(s.start)}–{hhmm(s.end)} · {t('gr.min', { n: mins })}</span>
          <span><Icon name="map-pin" size="xs" />{t('tr.loc.' + s.location)}</span>
          {s.kind === 'group' && <span><Icon name="users" size="xs" />{t('tr.spots', { n: dogs.length, max: prog?.capacity || dogs.length })}</span>}
          <span><Icon name="wallet" size="xs" />{f.money(s.price * (s.kind === 'group' ? dogs.length : 1))}</span>
        </p>
        {s.topic && <p className="pro-req__note" style={{ marginTop: '.25rem' }}>🎯 {s.topic}</p>}
        {isMissed(s) && <p className="tr-miss-line"><Icon name="alert-circle" size="xs" /> {missText(t, f, s)}</p>}

        {/* Attendance for group classes (before finishing) */}
        {s.kind === 'group' && s.status !== 'done' && (
          <div className="tr-attend">
            <small className="muted">{t('tr.present')} · {present}/{dogs.length}</small>
            {dogs.map((x) => (
              <button key={x.id} type="button" className="pro-check" aria-pressed={s.attendance[x.id] !== false} onClick={() => d.toggleAttendance(s, x.id)}>
                <Icon name="check" size="xs" /> {x.pet}
              </button>
            ))}
          </div>
        )}
        {s.kind === 'group' && s.status === 'done' && <p className="pro-meta" style={{ marginTop: '.25rem' }}>{dogs.map((x) => x.pet).join(', ')}</p>}
      </div>
      {s.status === 'inProgress' && <span className="pro-timer">{d.elapsed(s.startedAt)}</span>}

      <div className="pro-job__actions" style={layout === 'panel' ? { paddingLeft: 0 } : undefined}>
        {/* a session can be started on its own day only (tomorrow's "next session" must not offer Start) */}
        {s.status === 'booked' && isToday && <button type="button" className="btn btn--primary btn--xs" onClick={() => d.startSession(s)}><Icon name="play" size="xs" /> {t('tr.act.start')}</button>}
        {/* the private session's time has come and no dog: «Клиент не пришёл» right next to Start */}
        {canNoShow && <button type="button" className="btn btn--soft btn--xs" onClick={() => d.openMiss(s.id, 'noShow')}><Icon name="user-x" size="xs" /> {t('tr.miss.noShowT')}</button>}
        {s.status === 'inProgress' && <button type="button" className="btn btn--primary btn--xs" onClick={() => d.openReport(s.id)}><Icon name="clipboard-check" size="xs" /> {t('tr.act.finish')}</button>}
        {/* one main action + "Message"; edit, route and call in "⋯" — one line in every language (like the salon) */}
        {(first || dogs.length > 0) && !d.isOffline((first || dogs[0]).owner) && <button type="button" className="btn btn--soft btn--xs" onClick={() => d.messageOwner((first || dogs[0]).owner, s.id)}><Icon name="message-circle" size="xs" /> {t('tr.act.message')}</button>}
        <MoreMenu label={t('gr.act.more')}>
          {['booked', 'inProgress'].includes(s.status) && <button type="button" onClick={() => d.openSession({ id: s.id })}><Icon name="pencil" size="xs" /> {t('tr.act.edit')}</button>}
          {addr && s.location !== 'home' && <a href={mapsUrl(addr)} target="_blank" rel="noreferrer"><Icon name="navigation" size="xs" /> {t('tr.act.route')}</a>}
          {s.kind === 'private' && first?.phone && <a href={`tel:${first.phone.replace(/\s/g, '')}`}><Icon name="phone" size="xs" /> {t('tr.act.call')}</a>}
          {s.kind === 'private' && first && <button type="button" onClick={() => { d.setSelStudent(first.id); d.go('students'); }}><Icon name="paw-print" size="xs" /> {t('gr.act.client')}</button>}
          {!s.offerId && s.status === 'booked' && <button type="button" className="gr-more__danger" onClick={() => (s.kind === 'group' ? d.cancelSession(s) : d.openMiss(s.id, 'cancel'))}><Icon name="calendar-x" size="xs" /> {t('tr.ses.cancel')}</button>}
          {s.offerId && s.status === 'booked' && <button type="button" className="gr-more__danger" onClick={() => d.openCancelBooking(s.offerId)}><Icon name="calendar-x" size="xs" /> {t('pro.bc.act')}</button>}
        </MoreMenu>
      </div>
    </div>
  );
}

/* How the client paid me directly: cash · card · MobilePay · transfer */
export function PayMethods({ t, value, onChange }) {
  return (
    <div className="dash-chips" role="group" aria-label={t('tr.pay.title')}>
      {PAY_METHODS.map((m) => <button key={m} type="button" className="chip chip--sm" aria-pressed={value === m} onClick={() => onChange(m)}>{t('tr.pm.' + m)}</button>)}
    </div>
  );
}

/* The picked session in the week's side panel (Schedule): VisitPanel with the trainer's actions */
export function SessionPanel({ s }) {
  const f = useFmt();
  const d = useDash();
  const hint = useWhenHint();
  const { t } = f;
  const prog = d.programs[s.program];
  const dogs = s.students.map((id) => ({ id, ...d.students[id] })).filter((x) => x.pet);
  const first = dogs[0];
  const group = s.kind === 'group';
  const isToday = ymd(s.start) === ymd(new Date());
  const mins = Math.round((s.end - s.start) / 60e3);
  const addr = s.location === 'home' ? '' : PLACE_ADDR[s.location];
  const owner = first && ownerOf(first.owner);
  const course = !group && first ? courseOfSession(d, s, first.id) : null;
  const total = course ? courseTotal(d, course) : 0;
  const nth = course ? Math.min(total, (course.done || 0) + (s.status === 'done' ? 0 : 1)) : 0;
  const present = dogs.filter((x) => s.attendance[x.id] !== false).length;
  const wd = capFirst(new Intl.DateTimeFormat(f.locale, { weekday: 'short' }).format(s.start));
  const card = () => { d.setSelStudent(first.id); d.go('students'); };
  const canNoShow = !group && dogs.length > 0 && s.status === 'booked' && s.start <= new Date(); // once started, the client came
  const main = s.status === 'booked'
    ? <button type="button" className={`btn ${isToday && dogs.length ? 'btn--primary' : 'btn--soft'}`} disabled={!isToday || !dogs.length} onClick={() => d.startSession(s)}><Icon name="play" size="sm" /> {t('tr.act.start')}</button>
    : s.status === 'inProgress' ? <button type="button" className="btn btn--primary" onClick={() => d.openReport(s.id)}><Icon name="clipboard-check" size="sm" /> {t('tr.act.finish')}</button>
    : null;
  return (
    <VisitPanel
      img={first?.img} imgs={group ? dogs.map((x) => x.img) : null}
      kind={t('tr.kind.' + s.kind)}
      title={group ? d.progName(s.program) : first?.pet}
      sub={group ? t('tr.spots', { n: dogs.length, max: prog?.capacity || dogs.length }) : [first?.breed, d.progName(s.program)].filter(Boolean).join(' · ')}
      status={{ label: t('tr.st.' + s.status), cls: s.status === 'inProgress' ? 'pill--accent' : s.status === 'done' ? 'pill--primary' : isMissed(s) ? 'pill--red' : 'pill--muted' }}
      when={`${wd}, ${f.shortDate(ymd(s.start))} · ${hhmm(s.start)}–${hhmm(s.end)}`}
      whenSub={s.status === 'inProgress' && s.startedAt ? `${capFirst(t('vp.now'))} · ${d.elapsed(s.startedAt)}` : `${t('gr.min', { n: mins })} · ${hint(s.start, s.end)}`}
      main={main}
      mainHint={isMissed(s) ? missText(t, f, s) : s.status === 'booked' && group && !dogs.length ? t('tr.grp.empty') : s.status === 'booked' && !isToday ? t('vp.startHint') : null}
      quick={[
        !group && first?.phone ? { icon: 'phone', label: t('vp.call'), href: `tel:${first.phone.replace(/\s/g, '')}` } : null,
        first && !d.isOffline(first.owner) ? { icon: 'message-circle', label: t('vp.write'), onClick: () => d.messageOwner(first.owner, s.id) } : null,
        !group && first ? { icon: 'paw-print', label: t('vp.card'), onClick: card } : null,
        addr ? { icon: 'navigation', label: t('vp.route'), href: mapsUrl(addr) } : null,
      ].filter(Boolean).slice(0, 3)}
      owner={!group && owner ? { name: owner.name, img: owner.img, phone: first.phone } : null}
      rows={[
        { icon: 'graduation-cap', label: d.progName(s.program), value: total ? t('vp.lessonN', { n: nth, total }) : '' },
        s.topic && { icon: 'target', label: s.topic },
        { icon: 'map-pin', label: t('tr.loc.' + s.location), value: addr || '' },
        { icon: 'wallet', label: t('vp.total'), value: f.money(s.price * (group ? dogs.length : 1)), strong: true },
      ]}
      progress={total ? nth / total : null}
      extra={group && (
        <div className="vp__note">
          <p className="vp__lbl">{s.status === 'done' ? t('vp.dogs') : `${t('tr.present')} · ${present}/${dogs.length}`}</p>
          {s.status === 'done'
            ? <p>{dogs.map((x) => x.pet).join(', ')}</p>
            : (
              <div className="tr-attend" style={{ marginTop: 0 }}>
                {dogs.map((x) => (
                  <button key={x.id} type="button" className="pro-check" aria-pressed={s.attendance[x.id] !== false} onClick={() => d.toggleAttendance(s, x.id)}>
                    <Icon name="check" size="xs" /> {x.pet}
                  </button>
                ))}
              </div>
            )}
        </div>
      )}
      notes={group ? [] : [{ title: t('tr.stu.homework'), text: first?.homework }, { title: t('tr.stu.goals'), text: first?.goals }]}
      history={!group && first ? { title: t('vp.lessons'), items: (first.history || []).filter((h) => h.date !== ymd(s.start)).slice(0, 3).map((h) => ({ label: h.topic || d.progName(h.program), date: f.shortDate(h.date) })) } : null}
      foot={[
        ['booked', 'inProgress'].includes(s.status) && { icon: 'calendar-clock', label: t('tr.act.editMove'), onClick: () => d.openSession({ id: s.id }) },
        canNoShow && { icon: 'user-x', label: t('tr.miss.noShowT'), onClick: () => d.openMiss(s.id, 'noShow') },
        !s.offerId && s.status === 'booked' && { icon: 'calendar-x', label: t('tr.ses.cancel'), onClick: () => (group ? d.cancelSession(s) : d.openMiss(s.id, 'cancel')), danger: true },
        s.offerId && s.status === 'booked' && { icon: 'calendar-x', label: t('pro.bc.act'), onClick: () => d.openCancelBooking(s.offerId), danger: true },
      ]}
      onClose={() => d.setSelSession(null)}
    />
  );
}
