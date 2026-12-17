/* Home "Become a provider": the pitch on the left (facts from the market's rules, sign-up + open requests), and a
   "Start in 3 steps" window on the right — a ring timer fills step by step: it runs smoothly up to a step's minute
   (3 → 8 → 10), stops, the step is ticked at that very moment, a short pause, the next stretch; after the last one a
   "You're in search!" card with an example profile pops out.
   The loop runs only while the block is on screen; with reduced motion it shows the finished state. */
import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { useI18n } from '../i18n/I18nProvider.jsx';
import { marketOf } from '../lib/markets.js';
import { money } from '../lib/utils.js';
import Icon from './Icon.jsx';

const STEPS = [{ key: 's1', at: 3 }, { key: 's2', at: 8 }, { key: 's3', at: 10 }]; // minute the ring ticks each step
const TOTAL = 10;                 // minutes on the ring
/* One loop: a stretch of ring per step (ms ~ its minutes), a pause on each tick, the reward, then the ring empties */
const STRETCH_MS = 380;           // per minute of a step
const PAUSE_MS = 550;             // the ring rests on a fresh tick
const HOLD_MS = 2800, RESET_MS = 800;
const TIMELINE = (() => {
  const out = [];
  let from = 0;
  STEPS.forEach((s) => {
    out.push({ ms: Math.max(700, (s.at - from) * STRETCH_MS), from, to: s.at }); // fill up to the step
    out.push({ ms: s.at === TOTAL ? HOLD_MS : PAUSE_MS, from: s.at, to: s.at });   // rest on its tick (the last: the reward)
    from = s.at;
  });
  out.push({ ms: RESET_MS, from: TOTAL, to: 0 });                                  // empty again
  return out;
})();
const LOOP_MS = TIMELINE.reduce((a, x) => a + x.ms, 0);
/** Minutes on the ring at a moment of the loop */
function minuteAt(ms) {
  for (const seg of TIMELINE) {
    if (ms < seg.ms) return seg.from + (seg.to - seg.from) * ease(ms / seg.ms);
    ms -= seg.ms;
  }
  return 0;
}
const RING = 2 * Math.PI * 45;    // circumference of the r=45 circle
const EXAMPLE = { name: 'Aino', role: 'dogWalker', price: 12, kind: 'walk' }; // a Finnish example provider (Vantaa)
const ease = (x) => (1 - Math.cos(Math.PI * x)) / 2; // ease-in-out (sine): moves from the first moment, settles softly

export default function JoinProvider({ openRequests = 0 }) {
  const { t, locale } = useI18n();
  const rules = marketOf(); // the default market (Finland): its fee
  const box = useRef(null);
  const [min, setMin] = useState(0); // 0…10, fractional while filling

  useEffect(() => {
    const el = box.current;
    if (!el) return undefined;
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) { setMin(TOTAL); return undefined; }
    let raf = 0, start = 0, visible = false;
    const loop = (now) => {
      if (!start) start = now;
      setMin(minuteAt((now - start) % LOOP_MS));
      raf = requestAnimationFrame(loop);
    };
    const io = new IntersectionObserver(([e]) => {
      if (e.isIntersecting && !visible) { visible = true; start = 0; raf = requestAnimationFrame(loop); }
      else if (!e.isIntersecting && visible) { visible = false; cancelAnimationFrame(raf); }
    }, { threshold: 0.3 });
    io.observe(el);
    return () => { io.disconnect(); cancelAnimationFrame(raf); };
  }, []);

  const done = (at) => min >= at - 0.01; // the ring has arrived at the step (it rests there, see TIMELINE)
  const finished = done(TOTAL);
  return (
    <section id="join" className="section section--glow section--panel section--join">
      <div className="container join">
        <div className="join__pitch reveal">
          <p className="eyebrow">{t('join.eyebrow')}</p>
          <h2 className="section__title">{t('join.title')}</h2>
          <p className="section__lead">{t('join.lead')}</p>
          <ul className="join__facts">
            <li><Icon name="badge-check" size="sm" />{t('join.fact.fee', { pct: Math.round(rules.fee * 100) })}</li>
            <li><Icon name="wallet" size="sm" />{t('join.fact.payout')}</li>
            <li><Icon name="shield-check" size="sm" />{t('join.fact.held')}</li>
          </ul>
          <div className="join__ctas">
            <Link to="/signup?role=provider" className="btn btn--primary">{t('join.start')} <Icon name="arrow-right" size="sm" /></Link>
            <a href="#jobs" className="btn btn--line"><Icon name="megaphone" size="sm" />{openRequests > 0 ? t('join.requests', { n: openRequests }) : t('jobs.cta')}</a>
          </div>
        </div>

        <div className="card join__win reveal" data-delay="120" ref={box}>
          <h3 className="join__win-title"><Icon name="timer" />{t('join.steps.title')}</h3>
          <p className="join__win-sub">{t('join.steps.sub')}</p>
          <div className="join__clock">
            <div className="join__ring" role="img" aria-label={t('join.steps.sub')}>
              <svg viewBox="0 0 100 100" aria-hidden="true">
                <defs><linearGradient id="joinRingGrad" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stopColor="var(--secondary)" /><stop offset="1" stopColor="var(--primary)" /></linearGradient></defs>
                <circle className="join__ring-bg" cx="50" cy="50" r="45" />
                <circle className="join__ring-fg" cx="50" cy="50" r="45" style={{ strokeDasharray: RING, strokeDashoffset: RING * (1 - min / TOTAL) }} />
              </svg>
              <div className="join__ring-c"><b>{Math.round(min)}</b><span>{t('join.ofMin', { n: TOTAL })}</span></div>
            </div>
            <ol className="join__steps">
              {STEPS.map((s) => (
                <li key={s.key} className={done(s.at) ? 'is-done' : ''}>
                  <span className="join__tick"><Icon name="check" size="sm" /></span>
                  <div><b>{t(`join.${s.key}.t`)}</b><small>{t(`join.${s.key}.d`)}</small></div>
                  <span className="join__time">{t(`join.${s.key}.min`)}</span>
                </li>
              ))}
            </ol>
          </div>
          <div className={`join__reward${finished ? ' is-on' : ''}`} aria-hidden={!finished}>
            <span className="join__ava">{EXAMPLE.name[0]}</span>
            <div><b>{t('join.done.t')}</b><small>{EXAMPLE.name} · {t('prole.' + EXAMPLE.role)} · {t('price.' + EXAMPLE.kind, { p: money(locale, EXAMPLE.price) })}</small></div>
            <span className="join__live"><i />{t('join.done.live')}</span>
          </div>
        </div>
      </div>
    </section>
  );
}
