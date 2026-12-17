/* PetPals — dog trainer dashboard. Routes: /trainer/:view.
   Shared chrome, chat, requests, earnings and reviews come from ../provider/core.jsx;
   this file adds sessions (private / group, attendance, reports), students with skill progress and courses. */
import { needsMe } from '../provider/Invites.jsx';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { Navigate, useLocation, useParams } from 'react-router-dom';
import { HOME_OF, proName, userKey, useSession } from '../../lib/users.js';
import { readAccount } from '../../lib/account.js';
import { useI18n, useMeta } from '../../i18n/I18nProvider.jsx';
import Icon from '../../components/Icon.jsx';
import { initialsAvatar, phoneHit, ls, money2, toEur, ymd } from '../../lib/utils.js';
import { marketOf } from '../../lib/markets.js';
import { offerEur } from '../../lib/market.js';
import Messages from '../dashboard/views/Messages.jsx';
import { ClientModal } from '../provider/ClientModals.jsx';
import Requests from '../provider/views/Requests.jsx';
import Earnings from '../provider/views/Earnings.jsx';
import Reviews from '../provider/views/Reviews.jsx';
import { ProShell, clientKeyOf, offerTimes, stillRunning, useProCore, useSyncAccepted } from '../provider/core.jsx';
import { hhmm, ownerOf } from '../provider/shared.jsx';
import { weekRange } from '../provider/WeekGrid.jsx';
import { SERVICES } from '../dashboard/data.js';
import { SKILLS, TR, initialPrograms } from './data.js';
import { MissModal, ReportModal, SessionModal, StudentModal } from './modals.jsx';
import { MISSED, PLAN, activeCourses, courseFor, courseOfSession, courseTotal, coursesOf, focusOf, migrateStudent, newCourseId, skillLabel } from './shared.jsx';
import HoursModal from '../groomer/HoursModal.jsx';
import { busyKey, hoursOf } from '../groomer/availability.js';
import Today from './views/Today.jsx';
import Schedule from './views/Schedule.jsx';
import Students from './views/Students.jsx';
import Programs from './views/Programs.jsx';
import '../../styles/dashboard.css';
import '../../styles/provider.css';

const VIEWS = ['today', 'schedule', 'students', 'programs', 'requests', 'messages', 'earnings', 'reviews', 'profile'];
const SIDE = [['today', 'sun'], ['schedule', 'calendar-days'], ['students', 'paw-print'], ['programs', 'graduation-cap'],
  ['requests', 'inbox'], ['messages', 'messages-square'], ['earnings', 'wallet']];
/* Like the salon and sitter cabinets: reviews belong to the account (menu, My profile card), not the sidebar */
const EXTRA = [['reviews', 'star', 'tr.nav.reviews', 'acc.menu.reviewsD']];
const BOTTOM = [['today', 'sun', 'today'], ['schedule', 'calendar-days', 'schedule'], ['students', 'paw-print', 'students'], ['messages', 'messages-square', 'chat'], ['earnings', 'wallet', 'earnings']];
const TRAINING = (j) => j.svc === 'training';
/* Cabinet settings for one account: everything comes from the account's real bookings, reviews and payments */
const coreFor = (user) => ({
  card: user.card || null, baseSplit: null,
  account: { avatar: readAccount(user.id).avatar || '', profile: { first: '', last: '', email: user.email, phone: '', city: '', addr: '', zip: '', langs: '' } },
  base: '/trainer', views: VIEWS, storage: userKey(user.id, 'tr'), me: { id: user.id, role: 'trainer', name: proName(user), img: readAccount(user.id).avatar || '', rating: user.card?.rating ?? null }, convs: () => [], reviews: () => [], // reviews come from the shared store (lib/reviews.js)
  transactions: () => [], defaultConv: null, convPrice: { amount: 40, kind: 'session' }, jobFilter: TRAINING });
const mmss = (ms) => { const s = Math.max(0, Math.floor(ms / 1000)); return `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`; };

/* Signed-in trainer accounts only: others go to their own cabinet, guests to the login page */
export default function Trainer() {
  const user = useSession();
  const location = useLocation();
  if (!user) return <Navigate to={'/login?next=' + encodeURIComponent(location.pathname)} replace />;
  if (user.role !== 'trainer') return <Navigate to={HOME_OF[user.role]} replace />;
  return <TrainerPanel key={user.id} user={user} />;
}

function TrainerPanel({ user }) {
  const { t, locale } = useI18n();
  useMeta('meta.tr.title');
  const { view: rawView } = useParams();
  const view = VIEWS.includes(rawView) ? rawView : 'today';
  const cfg = useMemo(() => coreFor(user), [user.id]); // eslint-disable-line react-hooks/exhaustive-deps
  const core = useProCore(cfg);
  const { toast, postToOwner, addIncome } = core;

  // Courses exactly as the trainer typed them (price in their own currency); `programs` = the same with EUR prices
  // Courses & prices are saved: owners see them when they offer a job (lib/pros.js)
  const [programList, setPrograms] = useState(() => ls.get(userKey(user.id, 'programs'), null) || initialPrograms());
  const priceCur = marketOf().currency; // currency of the demo courses: the default market's (each saved course has its own in cur)
  // + the built-in 'custom' course: individual sessions on the owner's own request (length and price come from the student's plan)
  const programs = useMemo(() => ({ ...Object.fromEntries(Object.entries(programList).map(([k, v]) => [k, { ...v, price: toEur(Number(v.price) || 0, v.cur || priceCur) }])),
    custom: { on: true, kind: 'private', sessions: 0, min: 60, price: 0, capacity: 1, builtin: true } }),
    [programList, priceCur, t]); // eslint-disable-line react-hooks/exhaustive-deps
  // Sessions and students are kept in this browser, like the salon's appointments (they used to vanish on every reload)
  const [ownStudents, setStudents] = useState(() => Object.fromEntries(Object.entries(ls.get(userKey(user.id, 'students'), null) || {})
    // the old 🐶 picture of a dog added without a photo → its initial
    .map(([k, v]) => [k, migrateStudent(String(v.img || '').startsWith('data:image/svg') && String(v.img).includes('%F0%9F%90%B6') ? { ...v, img: initialsAvatar(v.pet, '') } : v)])));
  const [sessions, setSessions] = useState(() => {
    const saved = ls.get(userKey(user.id, 'sessions'), null);
    if (saved) return saved.map((x) => ({ ...x, start: new Date(x.start), end: new Date(x.end) }));
    return [];
  });
  useEffect(() => { ls.set(userKey(user.id, 'sessions'), sessions); }, [sessions, user.id]);
  useEffect(() => { ls.set(userKey(user.id, 'students'), ownStudents); }, [ownStudents, user.id]);
  const [selStudent, setSelStudent] = useState(null);
  const [selSession, setSelSession] = useState(null);
  const [weekOffset, setWeekOffset] = useState(0);
  const [, setTick] = useState(0);

  // Owners who accepted my offer: their dog becomes a student and the request a private session
  const firstPrivate = Object.entries(programs).find(([, p]) => p.on && p.kind === 'private')?.[0] || Object.keys(programs)[0];
  // an offer with my plan (answer to a training request): the dog is on that course, the plan's sessions are its topics
  const courseOfOffer = (x) => (x.plan?.course && programs[x.plan.course] ? x.plan.course : firstPrivate);
  const marketStudents = useMemo(() => Object.fromEntries(core.myOffers.filter((x) => x.status === 'accepted').sort((a, b) => a.ts - b.ts).map((x) => [clientKeyOf(x), {
    pet: x.pet, breed: '', age: 1, img: x.petImg, owner: 'm-' + x.id, phone: '', courses: [{ id: 'c1', program: courseOfOffer(x), done: 0, payments: [], startedAt: null, ...(x.plan ? { offerPlan: x.plan.sessions } : {}) }],
    skills: Object.fromEntries(SKILLS.map((k) => [k, 0])), goals: x.plan ? (x.notes || '') : '', homework: '', history: [],
  }])), [core.myOffers]); // eslint-disable-line react-hooks/exhaustive-deps
  const students = useMemo(() => ({ ...marketStudents, ...ownStudents }), [marketStudents, ownStudents]);
  const base = (st, id) => st[id] || marketStudents[id];
  const activeStudents = useMemo(() => Object.fromEntries(Object.entries(students).filter(([, s]) => !s.archivedAt && !s.deletedAt)), [students]);
  useSyncAccepted(core, setSessions, (x, list) => {
    const { start } = offerTimes(x);
    const sid = clientKeyOf(x);
    const prog = courseOfOffer(x);
    const first = x.plan?.sessions?.[0];
    return { id: Math.max(0, ...list.map((s) => s.id)) + 1, offerId: x.id, program: prog, kind: 'private', students: [sid],
      start, end: new Date(start.getTime() + (first?.min || programs[prog]?.min || 60) * 60e3), location: x.where === 'owner' ? 'home' : 'studio',
      topic: first?.topic || '', price: offerEur(x), status: 'booked', attendance: { [sid]: true } };
  });

  /* Working hours per weekday (Schedule → "Working hours"): owners see my free times in the home page search */
  const [hours, setHours] = useState(() => hoursOf(user.id, 'trainer'));
  // what is taken (sessions + offers waiting for the owner) — saved for the home page search (availability.js)
  useEffect(() => {
    const taken = [
      ...sessions.filter((s) => s.status !== 'cancelled' && !MISSED.includes(s.status)).map((s) => ({ start: s.start, end: s.end, offerId: s.offerId || null })),
      ...core.myOffers.filter((x) => x.status === 'pending').map((x) => { const { start } = offerTimes(x); return { start, end: new Date(start.getTime() + 60 * 60e3), offerId: x.id }; }),
    ];
    ls.set(busyKey(user.id), taken.map((s) => ({ start: s.start.toISOString(), end: s.end.toISOString(), offerId: s.offerId })));
  }, [sessions, core.myOffers, user.id]);

  const running = sessions.some((s) => s.status === 'inProgress');
  useEffect(() => {
    if (!running) return undefined;
    const id = setInterval(() => setTick((n) => n + 1), 1000);
    return () => clearInterval(id);
  }, [running]);

  // Course name: own name from "Courses & prices", else the translated standard one
  // a course name; a plain service key (a review of «training» booked on the site) gets its translated service name, not the raw key
  const progName = (k) => programs[k]?.name?.trim() || (t('tr.prog.' + k) !== 'tr.prog.' + k ? t('tr.prog.' + k) : SERVICES[k] ? t(SERVICES[k].key) : k);
  const sessionTitle = (s) => (s.kind === 'group' ? progName(s.program) : `${students[s.students[0]]?.pet || ''} · ${progName(s.program)}`);
  const requests = useMemo(() => sessions.map((s) => ({ id: s.id, svc: 'training', pet: s.students.map((x) => students[x]?.pet).join(', '), from: ymd(s.start), to: ymd(s.end) })), [sessions, students]);
  const patch = (id, p) => setSessions((ss) => ss.map((x) => (x.id === id ? { ...x, ...p } : x)));
  const updateCourse = (id, courseId, fn) => setStudents((st) => {
    const b = base(st, id);
    return { ...st, [id]: { ...b, courses: coursesOf(b).map((c) => (c.id === courseId ? { ...c, ...fn(c) } : c)) } };
  });
  /* A session being booked: which course it counts for, for each of its dogs. A dog not on this course yet is enrolled
     (booking Rocky on "Basic obedience" = Rocky joins it); an individual session without a request stays a one-off */
  function withCourses(data) {
    const map = { ...(data.courses || {}) };
    const enrolled = [];
    const add = {};
    data.students.forEach((sid) => {
      if (map[sid] && coursesOf(students[sid]).some((c) => c.id === map[sid])) return;
      const c = courseFor({ programs }, students[sid], data.program);
      if (c) { map[sid] = c.id; return; }
      if (data.program === PLAN || !programs[data.program]) { map[sid] = null; return; }
      map[sid] = newCourseId(); add[sid] = map[sid]; enrolled.push(sid);
    });
    if (enrolled.length) {
      setStudents((st) => {
        const next = { ...st };
        enrolled.forEach((sid) => { const b = base(st, sid); next[sid] = { ...b, courses: [...coursesOf(b), { id: add[sid], program: data.program, done: 0, payments: [], startedAt: ymd(new Date()) }] }; });
        return next;
      });
    }
    return { data: { ...data, courses: map }, enrolled };
  }

  const actions = {
    /* a group (sessions sharing a groupId): who is in it — every session not held yet gets this list; new dogs join the course */
    // names: pets just added (not in `students` yet) for the toast. Never more dogs than the course has places → false
    setGroupDogs(groupId, dogs, { names = {} } = {}) {
      const list = sessions.filter((x) => x.groupId === groupId && x.status === 'booked');
      if (!list.length) return false;
      const cap = Number(programs[list[0].program]?.capacity) || 0;
      if (cap && dogs.length > cap && dogs.length > list[0].students.length) { toast(t('tr.ses.full', { n: cap })); return false; }
      const { data, enrolled } = withCourses({ students: dogs, program: list[0].program, courses: {} });
      if (enrolled.length) toast(t('tr.toast.enrolled', { pet: enrolled.map((x) => students[x]?.pet || names[x]).join(', '), program: progName(list[0].program) }));
      setSessions((ss) => ss.map((x) => (x.groupId === groupId && x.status === 'booked'
        ? { ...x, students: dogs, courses: { ...(x.courses || {}), ...data.courses }, attendance: Object.fromEntries(dogs.map((k) => [k, x.attendance?.[k] !== false])) } : x)));
      if (!enrolled.length) toast(t('tr.grp.saved'));
      return true;
    },
    /* A group set up by mistake: gone with all its sessions — only while none of them has been held (history stays).
       Its dogs leave it; the course it enrolled them on goes too if they have nothing else on it. */
    deleteGroup(groupId) {
      const list = sessions.filter((x) => x.groupId === groupId);
      if (!list.length) return false;
      if (list.some((x) => x.status !== 'booked' || x.offerId)) { toast(t('tr.grp.delHeld')); return false; }
      const ids = new Set(list.map((x) => x.id));
      const dogs = [...new Set(list.flatMap((x) => x.students))];
      // a dog's course from this group: nothing done on it, and no session outside the group counts for it
      const drop = {};
      dogs.forEach((sid) => {
        const cid = list.map((x) => x.courses?.[sid]).find(Boolean);
        const c = coursesOf(base(students, sid)).find((y) => y.id === cid);
        if (!c || (c.done || 0) > 0 || (base(students, sid).history || []).some((h) => h.courseId === cid)) return;
        if (sessions.some((x) => !ids.has(x.id) && x.courses?.[sid] === cid)) return;
        drop[sid] = cid;
      });
      if (Object.keys(drop).length) {
        setStudents((st) => {
          const next = { ...st };
          Object.entries(drop).forEach(([sid, cid]) => { const b = base(st, sid); next[sid] = { ...b, courses: coursesOf(b).filter((y) => y.id !== cid) }; });
          return next;
        });
      }
      setSessions((ss) => ss.filter((x) => !ids.has(x.id)));
      if (ids.has(selSession)) setSelSession(null);
      toast(t('tr.grp.deleted', { program: progName(list[0].program) }));
      return true;
    },
    elapsed: (startedAt) => mmss(Date.now() - startedAt),
    progName, sessionTitle,
    startSession(s) {
      patch(s.id, { status: 'inProgress', startedAt: Date.now() });
      const owners = [...new Set(s.students.filter((x) => s.attendance[x] !== false).map((x) => students[x]?.owner).filter(Boolean))];
      owners.forEach((o) => {
        const pets = s.students.filter((x) => students[x]?.owner === o).map((x) => students[x].pet).join(', ');
        postToOwner(o, s.id, t('tr.msg.started', { pet: pets }));
      });
      toast(t('tr.toast.started'));
    },
    toggleAttendance(s, sid) { patch(s.id, { attendance: { ...s.attendance, [sid]: s.attendance[sid] === false } }); },
    /* paidNow: { [studentId]: { amount (EUR), method } } — a client paying me directly for this session (individual request) */
    finishSession(s, { skills, present, homework, notes, send, earned, paidNow = {} }) {
      const attended = s.students.filter((x) => present[x]);
      patch(s.id, { status: 'done', attendance: present, homework, duration: mmss(Date.now() - (s.startedAt || Date.now())) });
      const today = ymd(new Date());
      // each dog: the session counts for its course (the one booked, else the running one of this programme);
      // its last session finishes that course (and the owner gets a summary)
      // a group goes on without a dog that did not come: no make-up, its session is used up (as in group classes everywhere)
      const absent = s.kind === 'group' ? s.students.filter((x) => !present[x]) : [];
      const courseOf = Object.fromEntries([...attended, ...absent].map((sid) => [sid, courseOfSession({ students, programs }, s, sid)]));
      patch(s.id, { courses: { ...(s.courses || {}), ...Object.fromEntries([...attended, ...absent].map((sid) => [sid, courseOf[sid]?.id || null])) } });
      const finished = attended.filter((sid) => { const c = courseOf[sid]; const total = courseTotal({ programs }, c); return c && total > 0 && !c.completedAt && (c.done || 0) + 1 >= total; });
      setStudents((st) => {
        const next = { ...st };
        attended.forEach((sid) => {
          const b = base(st, sid);
          const c = courseOf[sid];
          const pay = paidNow[sid];
          next[sid] = {
            ...b, skills: { ...b.skills, ...skills[sid] },
            courses: coursesOf(b).map((x) => (x.id !== c?.id ? x : {
              ...x, done: Math.min((x.done || 0) + 1, courseTotal({ programs }, x) || 99),
              ...(finished.includes(sid) ? { completedAt: today } : {}),
              ...(pay ? { payments: [...(x.payments || []), { date: today, amount: pay.amount, method: pay.method }] } : {}),
            })),
            homework: homework || b.homework,
            history: [{ date: ymd(s.start), program: s.program, courseId: c?.id || null, topic: s.topic, report: notes, homework }, ...b.history],
          };
        });
        absent.forEach((sid) => {
          const b = base(st, sid);
          const c = courseOf[sid];
          if (!b) return;
          next[sid] = { ...b,
            courses: coursesOf(b).map((x) => {
              if (x.id !== c?.id) return x;
              const total = courseTotal({ programs }, x);
              return { ...x, done: Math.min((x.done || 0) + 1, total || 99), ...(total && (x.done || 0) + 1 >= total && !x.completedAt ? { completedAt: today } : {}) };
            }),
            history: [{ date: ymd(s.start), program: s.program, courseId: c?.id || null, topic: s.topic, missed: 'absent', report: t('tr.miss.hist.absent') }, ...(b.history || [])] };
        });
        return next;
      });
      finished.forEach((sid) => {
        const st = students[sid];
        const total = courseTotal({ programs }, courseOf[sid]);
        const sk = focusOf(st).map((k) => `${skillLabel(t, k)} ${(skills[sid]?.[k] ?? st.skills?.[k] ?? 0)}/5`).join(', ');
        if (send) postToOwner(st.owner, s.id, t('tr.done.msg', { pet: st.pet, done: total, total, skills: sk }));
        setTimeout(() => toast(t('tr.done.toast', { pet: st.pet })), 1800);
      });
      if (send) {
        attended.forEach((sid) => {
          const st = students[sid];
          const sk = focusOf(st).filter((k) => (skills[sid]?.[k] ?? 0) > 0).map((k) => `${skillLabel(t, k)} ${skills[sid][k]}/5`).join(', ');
          postToOwner(st.owner, s.id, t('tr.msg.report', { pet: st.pet, topic: s.topic || progName(s.program), skills: sk || '—', homework: homework || '—' }) + (notes ? `\n${notes}` : ''));
        });
      }
      // Income per dog that attended (one owner can have several dogs)
      // dogs booked through PetPals ('m-<offerId>') are paid via the escrow after the owner confirms; the rest directly
      // an individual request (a client without a PetPals account) is paid directly: income only when the payment is marked
      attended.forEach((sid) => {
        if (String(sid).startsWith('m-')) {
          // a dog booked through PetPals (student 'm-<owner>:<pet>'): the booking of this session, else its booking
          // still running on this day → handed over to the owner (escrow)
          const day = ymd(new Date(s.start));
          const offer = (s.offerId && core.myOffers.find((x) => x.id === s.offerId && clientKeyOf(x) === sid))
            || core.myOffers.find((x) => x.status === 'accepted' && clientKeyOf(x) === sid && x.from <= day && (x.plan || (x.to || x.from) >= day) && stillRunning(core.mk, x));
          // a course paid as one booking: the owner is asked to confirm (and the money released) only after its last session
          const need = offer?.plan?.sessions?.length || 1;
          const held = offer ? sessions.filter((x) => x.id !== s.id && ['done', 'noShow'].includes(x.status) && x.students.includes(sid) && ymd(new Date(x.start)) >= offer.from).length + 1 : 0;
          if (offer && held >= need) core.completeOffer(offer.id);
        }
        else if (courseOfSession({ students, programs }, s, sid)?.plan) { if (paidNow[sid]) addIncome('training', students[sid].owner, paidNow[sid].amount, 'direct'); }
        else addIncome('training', students[sid].owner, s.price);
      });
      toast(t('tr.toast.reported', { amount: money2(locale, earned) }));
    },
    saveSession({ id, ...raw }) {
      // a group session never takes more dogs than the course has places (an old over-full one may keep its dogs, not add)
      const cap = raw.kind === 'group' ? Number(programs[raw.program]?.capacity) || 0 : 0;
      const had = id != null ? sessions.find((x) => x.id === id)?.students.length || 0 : 0;
      if (cap && raw.students.length > cap && raw.students.length > had) { toast(t('tr.ses.full', { n: cap })); return false; }
      const { data, enrolled } = withCourses(raw);
      if (enrolled.length) toast(t('tr.toast.enrolled', { pet: enrolled.map((x) => students[x]?.pet).join(', '), program: progName(raw.program) }));
      if (id != null) {
        patch(id, { ...data, attendance: Object.fromEntries(data.students.map((x) => [x, true])) });
        // a group: the dogs now in it are the group's from this session on (the later, not yet held sessions follow)
        const was = sessions.find((x) => x.id === id);
        if (was?.groupId && data.kind === 'group') {
          setSessions((ss) => ss.map((x) => (x.id !== id && x.groupId === was.groupId && x.status === 'booked' && x.start >= was.start
            ? { ...x, students: data.students, courses: { ...(x.courses || {}), ...data.courses }, attendance: Object.fromEntries(data.students.map((k) => [k, x.attendance?.[k] !== false])) } : x)));
        }
        toast(t('tr.toast.updated'));
      } else if (data.repeat > 1) {
        // a series: the same weekday and time, every week (the dialog checked every date)
        // slots: every session's own start / end (weekly, or each on its own day and time)
        const { repeat, slots, ...one } = data;
        const nid = Math.max(0, ...sessions.map((s) => s.id)) + 1;
        const wk = (dt, i) => { const x = new Date(dt); x.setDate(x.getDate() + 7 * i); return x; };
        const list = slots?.length ? slots : Array.from({ length: repeat }, (_, i) => ({ start: wk(one.start, i), end: wk(one.end, i) }));
        const groupId = one.kind === 'group' ? 'g' + nid : undefined;
        setSessions((ss) => [...ss, ...list.map((sl, i) => ({ id: nid + i, status: 'booked', attendance: Object.fromEntries(one.students.map((x) => [x, true])), ...one, ...(groupId ? { groupId } : {}), start: sl.start, end: sl.end }))]);
        setSelSession(nid);
        toast(one.kind === 'group' ? t('tr.grp.toast', { n: repeat, program: progName(one.program) }) : t('tr.toast.series', { n: repeat, pet: students[one.students[0]]?.pet || '' }));
        return;
      } else {
        const nid = Math.max(0, ...sessions.map((s) => s.id)) + 1;
        setSessions((ss) => [...ss, { id: nid, status: 'booked', attendance: Object.fromEntries(data.students.map((x) => [x, true])), ...data }]);
        setSelSession(nid);
        const what = data.kind === 'group' ? progName(data.program) : `${students[data.students[0]]?.pet} · ${progName(data.program)}`;
        toast(t('tr.toast.created', { what, date: new Intl.DateTimeFormat(locale, { day: 'numeric', month: 'short' }).format(data.start), time: hhmm(data.start) }));
      }
    },
    /* The owner's side of a private session that did not happen (terms = the market's, as for PetPals bookings):
       kind 'late'   — the owner cancels less than freeCancelHours before: lateCancelShare of the session's price, the session stays in the package;
       kind 'noShow' — no word and no dog: the session is used up (counts as held), full price.
       excused (sudden illness / accident) or cancelled in time → no fee, the session simply goes (like cancelSession).
       Kept in the schedule crossed out, with the fee, for disputes. */
    markMissed(s, { kind, excused = false, send = true }) {
      const sid = s.students[0];
      const st = students[sid];
      if (!st) return;
      const rules = marketOf();
      const free = kind === 'late' && (s.start - Date.now()) / 3600e3 >= rules.freeCancelHours;
      if (excused || free) {
        setSessions((ss) => ss.filter((x) => x.id !== s.id));
        if (selSession === s.id) setSelSession(null);
        if (send) postToOwner(st.owner, s.id, t('tr.miss.msg.free', { pet: st.pet, date: new Intl.DateTimeFormat(locale, { day: 'numeric', month: 'short' }).format(s.start), time: hhmm(s.start) }));
        toast(t('tr.miss.toast.free'));
        return;
      }
      const c = courseOfSession({ students, programs }, s, sid);
      const per = c?.plan ? Number(c.plan.price) || 0 : Number(s.price) || 0;
      const fee = Math.round(per * (kind === 'late' ? rules.lateCancelShare : 1) * 100) / 100;
      const today = ymd(new Date());
      const market = String(sid).startsWith('m-');
      if (kind === 'noShow') {
        // used up: one more session of the course (the last one finishes it), a line in the history
        const total = courseTotal({ programs }, c);
        setStudents((all) => {
          const b = base(all, sid);
          return { ...all, [sid]: { ...b,
            courses: coursesOf(b).map((x) => (x.id !== c?.id ? x : { ...x, done: Math.min((x.done || 0) + 1, total || 99), ...(total && (x.done || 0) + 1 >= total ? { completedAt: today } : {}) })),
            history: [{ date: ymd(s.start), program: s.program, courseId: c?.id || null, missed: 'noShow', report: t('tr.miss.hist.noShow') }, ...(b.history || [])] } };
        });
        if (market) {
          // a PetPals booking: the owner already paid — the session counts as held, the booking completes after its last one
          const day = ymd(new Date(s.start));
          const offer = (s.offerId && core.myOffers.find((x) => x.id === s.offerId)) || core.myOffers.find((x) => x.status === 'accepted' && clientKeyOf(x) === sid && x.from <= day && stillRunning(core.mk, x));
          const need = offer?.plan?.sessions?.length || 1;
          const held = offer ? sessions.filter((x) => x.id !== s.id && ['done', 'noShow'].includes(x.status) && x.students.includes(sid) && ymd(new Date(x.start)) >= offer.from).length + 1 : 0;
          if (offer && held >= need) core.completeOffer(offer.id);
        } else if (!c?.plan) addIncome('training', st.owner, fee, 'direct');
        // an individual request: per session → its price is owed now (done + 1); a package → already paid, just used up
      } else if (c?.plan) {
        updateCourse(sid, c.id, (x) => ({ fees: [...(x.fees || []), { date: today, amount: fee, kind: 'late' }] }));
      } else addIncome('training', st.owner, fee, 'direct');
      patch(s.id, { status: kind === 'late' ? 'lateCancel' : 'noShow', miss: { fee, at: today, pkg: c?.plan?.pay === 'package' && kind === 'noShow' } });
      if (send) postToOwner(st.owner, s.id, t(kind === 'late' ? 'tr.miss.msg.late' : 'tr.miss.msg.noShow', { pet: st.pet, date: new Intl.DateTimeFormat(locale, { day: 'numeric', month: 'short' }).format(s.start), time: hhmm(s.start), fee: money2(locale, fee) }));
      toast(t(kind === 'late' ? 'tr.miss.toast.late' : 'tr.miss.toast.noShow', { pet: st.pet, fee: money2(locale, fee) }));
    },
    openMiss: (id, mode) => core.setModal({ miss: { id, mode } }),
    cancelSession(s) {
      if (s.offerId) { core.setModal({ proCancel: s.offerId }); return; }
      setSessions((ss) => ss.filter((x) => x.id !== s.id));
      if (selSession === s.id) setSelSession(null);
      toast(t('tr.toast.cancelled'));
    },

    /* Archive (a "trash"): the card leaves the lists, search and booking dialogs; it can be restored any time */
    archiveStudent(id) {
      setStudents((cs) => ({ ...cs, [id]: { ...base(cs, id), archivedAt: ymd(new Date()) } }));
      if (selStudent === id) setSelStudent(null);
      toast(t('arc.toast', { pet: students[id]?.pet || '' }));
    },
    restoreStudent(id) {
      setStudents((cs) => ({ ...cs, [id]: { ...base(cs, id), archivedAt: null } }));
      setSelStudent(id);
      toast(t('arc.restored', { pet: students[id]?.pet || '' }));
    },
    /* For good: notes, phone, photos and history go; only the pet's name stays for past bookings and earnings */
    deleteStudent(id) {
      const c = students[id];
      setStudents((cs) => ({ ...cs, [id]: { pet: c?.pet || '', species: c?.species, img: c?.img, owner: c?.owner, size: c?.size, courses: [], skills: {}, history: [], deletedAt: ymd(new Date()) } }));
      if (selStudent === id) setSelStudent(null);
      toast(t('arc.deleted', { pet: c?.pet || '' }));
    },
    updateStudent(id, p, msg = 'tr.toast.saved') {
      setStudents((st) => ({ ...st, [id]: { ...base(st, id), ...p } }));
      if (msg) toast(t(msg));
    },
    /* The client paid me directly (cash, card, MobilePay, transfer) for an individual request: on that course and in Earnings */
    recordPayment(id, courseId, { amount, method }) {
      const a = Math.round((Number(amount) || 0) * 100) / 100;
      if (a <= 0) return false;
      updateCourse(id, courseId, (c) => ({ payments: [...(c.payments || []), { date: ymd(new Date()), amount: a, method }] }));
      addIncome('training', students[id].owner, a, 'direct');
      toast(t('tr.pay.toast', { amount: money2(locale, a) }));
      return true;
    },
    /* More (or fewer) sessions in an individual request — also after it was finished: it goes on */
    extendPlan(id, courseId, n) {
      updateCourse(id, courseId, (c) => {
        const sessions = Math.max(1, c.done || 0, n);
        return { plan: { ...c.plan, sessions }, completedAt: sessions > (c.done || 0) ? null : c.completedAt || ymd(new Date()) };
      });
    },
    /* A dog joins one of my courses: added next to the others (a finished one can be taken again) */
    enroll(id, program) {
      if (courseFor({ programs }, students[id], program)) { toast(t('tr.crs.already', { pet: students[id].pet, program: progName(program) })); return null; }
      const cid = newCourseId();
      setStudents((st) => { const b = base(st, id); return { ...st, [id]: { ...b, courses: [...coursesOf(b), { id: cid, program, done: 0, payments: [], startedAt: ymd(new Date()) }] } }; });
      toast(t('tr.toast.enrolled', { pet: students[id].pet, program: progName(program) }));
      return cid;
    },
    /* An individual request for a dog I already have: plan + the commands asked for (added to its list) */
    addPlan(id, { plan, focus = [], paidNow = null }) {
      const cid = newCourseId();
      setStudents((st) => {
        const b = base(st, id);
        const items = [...new Set([...(b.focus || []), ...focus])];
        return { ...st, [id]: { ...b, focus: items, skills: { ...Object.fromEntries(focus.map((k) => [k, 0])), ...b.skills },
          courses: [...coursesOf(b), { id: cid, program: PLAN, done: 0, plan, startedAt: ymd(new Date()),
            payments: paidNow ? [{ date: ymd(new Date()), amount: paidNow.amount, method: paidNow.method }] : [] }] } };
      });
      if (paidNow) addIncome('training', students[id].owner, paidNow.amount, 'direct');
      toast(t('tr.crs.planAdded', { pet: students[id].pet }));
      return cid;
    },
    /* Finished early (the owner stopped, the dog is ready): counts as finished with the sessions done so far */
    finishCourse(id, courseId) {
      updateCourse(id, courseId, () => ({ completedAt: ymd(new Date()), early: true }));
      toast(t('tr.crs.finished', { pet: students[id].pet }));
    },
    /* Booked by mistake: a course without a single session yet can simply go (its booked sessions stay as one-offs) */
    removeCourse(id, courseId) {
      const crs = coursesOf(base(students, id)).find((c) => c.id === courseId);
      // its sessions not held yet: linked to it, or (older ones without the link) on the same programme
      const ofIt = (x) => x.students.includes(id) && x.status === 'booked' && !x.offerId
        && (x.courses?.[id] ? x.courses[id] === courseId : !!crs && x.program === crs.program && !(x.courses && id in x.courses));
      const n = sessions.filter(ofIt).length;
      setStudents((st) => { const b = base(st, id); return { ...st, [id]: { ...b, courses: coursesOf(b).filter((c) => c.id !== courseId) } }; });
      setSessions((ss) => ss.flatMap((x) => {
        if (ofIt(x)) {
          if (x.students.length <= 1) return []; // booked by mistake: gone from the schedule
          const { [id]: _a, ...att } = x.attendance || {}; const { [id]: _c, ...cs } = x.courses || {};
          return [{ ...x, students: x.students.filter((y) => y !== id), attendance: att, courses: cs }];
        }
        return [x.courses?.[id] === courseId ? { ...x, courses: { ...x.courses, [id]: null } } : x];
      }));
      if (sessions.some((x) => x.id === selSession && ofIt(x) && x.students.length <= 1)) setSelSession(null);
      toast(n ? t('tr.crs.removedN', { n }) : t('tr.crs.removed'));
    },
    saveHours(h) { setHours(h); ls.set(userKey(user.id, 'hours'), h); toast(t('gr.hours.saved')); },
    openHours: () => core.setModal('hours'),
    savePrograms(p) { setPrograms(p); ls.set(userKey(user.id, 'programs'), p); toast(t('tr.toast.programs')); },
    openSession: (state) => core.setModal({ session: state }),
    openStudent: (state = {}) => core.setModal({ student: state }),
    /* A student the trainer adds by hand (phone, park, a friend's dog…): saved with the others; returns the new id */
    addStudent({ pet, breed, age, owner, phone, program, goals, img, plan = null, focus = [], paidNow = null }) {
      const base = pet.toLowerCase().replace(/[^a-z0-9а-яёіїєґäöå]+/gi, '-').replace(/^-|-$/g, '') || 'dog';
      let id = base; while (students[id]) id += '-2';
      const first = plan || program ? [{ id: 'c1', program: plan ? PLAN : program, done: 0, ...(plan ? { plan } : {}), startedAt: ymd(new Date()),
        payments: paidNow ? [{ date: ymd(new Date()), amount: paidNow.amount, method: paidNow.method }] : [] }] : [];
      setStudents((st) => ({ ...st, [id]: { pet, breed, age: age === '' ? null : Number(age), img, owner, phone, courses: first, focus,
        skills: Object.fromEntries([...SKILLS, ...focus].map((k) => [k, 0])), goals, homework: '', history: [] } }));
      if (paidNow) addIncome('training', owner, paidNow.amount, 'direct');
      setSelStudent(id);
      toast(t('tr.sm.toast', { pet }));
      return id;
    },
    openReport: (id) => core.setModal({ report: id }),
  };

  const ctx = {
    ...core, ...actions, view, pro: { ...TR, ...core.identity, rating: core.rated.rating, reviews: core.rated.count }, programs, programList, priceCur, students, activeStudents, sessions, bookings: sessions, requests, hours, reviewsInProfile: true,
    selStudent, setSelStudent, selSession, setSelSession, weekOffset, setWeekOffset, settings: { radius: ls.get(userKey(user.id, 'radius'), 50) }, radii: [10, 25, 50, 0],
    // how far requests are shown (Requests → Nearby, the home page job board); 0 = any distance
    radius: ls.get(userKey(user.id, 'radius'), 50), setRadius: (r) => { ls.set(userKey(user.id, 'radius'), r); setTick((n) => n + 1); },
    weekly: Array(8).fill(0), earnBase: { month: 0, total: 0 }, ratingSplit: core.rated.split,
    reviewFilters: ['puppy', 'obedience', 'leash', 'reactivity'], reviewLabel: progName,
    singleService: true, reqLeadKey: 'tr.req.lead',
    msgConfig: { emptyKey: 'pro.msg.emptyD',
      // name / photo in the chat head → the owner's profile (pets, my cards, call / write), as in the sitter's cabinet
      onPerson: (c) => core.setModal({ client: c.id }),
      replyPrefix: 'pro.reply.',
      // the chat's dossier: the dog as my student (course and progress, homework, owner's goals) + book / open its card
      dossier: ({ pet, owner }, d) => {
        const live = Object.entries(d.students).filter(([, s]) => !s.deletedAt && s.pet === pet);
        const hit = live.find(([, s]) => ownerOf(s.owner).name === owner) || (live.length === 1 ? live[0] : null);
        if (!hit) return { actions: [{ icon: 'calendar-plus', label: t('tr.newSession'), onClick: () => d.openSession({ preset: {} }) }] };
        const [id, s] = hit;
        const c = activeCourses(d, s)[0];
        const total = c ? courseTotal(d, c) : 0;
        return {
          img: s.img, sub: s.breed,
          blocks: [
            c && { title: t('tr.crs.title'), text: `${c.program === PLAN ? t('tr.plan.title') : d.progName(c.program)} · ${t('tr.stu.progress', { done: c.done || 0, total })}`, pct: total ? Math.round(((c.done || 0) / total) * 100) : null },
            s.homework && { title: t('tr.stu.homework'), text: s.homework },
            s.goals && { title: t('tr.stu.goals'), text: s.goals },
          ],
          actions: [
            !s.archivedAt && { icon: 'calendar-plus', label: t('tr.stu.book'), onClick: () => d.openSession({ preset: { student: id } }) },
            { icon: 'paw-print', label: t('dash.dos.card'), onClick: () => { d.setSelStudent(id); d.go('students'); } },
          ].filter(Boolean),
        };
      },
      actions: () => (
        <button type="button" className="btn btn--primary btn--xs" onClick={() => actions.openSession({ preset: {} })}>
          <Icon name="calendar-check" size="xs" /> <span>{t('tr.newSession')}</span>
        </button>
      ),
    },
  };

  const buildSearch = useCallback((q, f, d) => {
    const norm = (s) => String(s ?? '').toLowerCase();
    const out = [];
    const names = (s) => activeCourses(d, s).map((c) => d.progName(c.program)).join(', ');
    const st = Object.entries(d.activeStudents).filter(([, s]) => [s.pet, s.breed, ownerOf(s.owner).name, s.phone, s.goals, s.homework, names(s)].map(norm).join(' ').includes(q) || phoneHit(s.phone, q))
      .map(([id, s]) => ({ key: 's' + id, icon: 'paw-print', tile: 'tile--secondary', title: s.pet, sub: [names(s), ownerOf(s.owner).name, phoneHit(s.phone, q) && s.phone].filter(Boolean).join(' · '),
        run: () => { d.setSelStudent(id); d.go('students'); } }));
    if (st.length) out.push([t('tr.nav.students'), st]);
    const ss = d.sessions.filter((s) => [d.sessionTitle(s), s.topic, ...s.students.map((x) => d.students[x]?.pet)].map(norm).join(' ').includes(q))
      .sort((a, b) => a.start - b.start)
      .map((s) => ({ key: 'x' + s.id, icon: 'calendar-days', tile: 'tile--accent', title: d.sessionTitle(s), sub: `${f.shortDate(ymd(s.start))} ${hhmm(s.start)} · ${t('tr.st.' + s.status)}`,
        run: () => { d.setWeekOffset(Math.floor((s.start - weekRange(0).start) / (7 * 864e5))); d.setSelSession(s.id); d.go('schedule'); } }));
    if (ss.length) out.push([t('tr.nav.schedule'), ss]);
    const cs = d.convs.filter((c) => norm(c.name).includes(q) || c.msgs.some((m) => norm(m[1]).includes(q)))
      .map((c) => ({ key: 'c' + c.id, icon: 'message-circle', tile: 'tile--accent', title: c.name, sub: c.msgs.at(-1)?.[1] || '', run: () => { d.go('messages'); d.openConv(c.id); } }));
    if (cs.length) out.push([t('tr.nav.messages'), cs]);
    return out;
  }, [t]);

  return (
    <ProShell
      ctx={ctx} view={view} tag={t('tr.badge')}
      side={SIDE.map(([v, ic]) => [v, ic, t('tr.nav.' + v)])}
      bottom={BOTTOM.map(([v, ic, k]) => [v, ic, t('tr.navm.' + k)])}
      counts={{ today: core.invites.filter(needsMe).length, requests: core.invites.filter(needsMe).length + core.cancels.length, messages: core.unread }}
      notifs={[]}
      user={{ img: core.account.avatar, name: proName(user), sub: core.rated.rating != null ? `★ ${core.rated.rating} · ${t('pro.reviewsCount', { n: core.rated.count })}` : t('pro.newAccount'), onClick: () => core.go('programs') }}
      search={{ build: buildSearch, placeholderKey: 'tr.search' }}
      extra={EXTRA.map(([v, ic, label, hint]) => [v, ic, t(label), t(hint)])}
      extraModals={<><ClientModal target={core.modal?.client ?? null} onClose={core.closeModal} /><SessionModal state={core.modal?.session || null} /><ReportModal id={core.modal?.report ?? null} /><MissModal state={core.modal?.miss || null} /><StudentModal state={core.modal?.student || null} />
        <HoursModal open={core.modal === 'hours'} items={sessions} labelOf={(s) => s.students.map((x) => students[x]?.pet).filter(Boolean).join(', ')} leadKey="tr.hours.lead" /></>}
    >
      {view === 'today' && <Today />}
      {view === 'schedule' && <Schedule />}
      {view === 'students' && <Students />}
      {view === 'programs' && <Programs />}
      {view === 'requests' && <Requests />}
      {view === 'messages' && <Messages />}
      {view === 'earnings' && <Earnings />}
      {view === 'reviews' && <Reviews />}
    </ProShell>
  );
}

