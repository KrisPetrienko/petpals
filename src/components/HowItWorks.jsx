/* Home "How it works": four steps on a road. As the section scrolls into view the road fills
   and a paw walks along it, lighting each step it reaches. Horizontal on wide screens,
   vertical (road on the left) on narrow ones. */
import { useEffect, useRef } from 'react';
import { useI18n } from '../i18n/I18nProvider.jsx';
import Icon from './Icon.jsx';

const STEPS = [
  ['search', 'map-pin'],
  ['calendar-check', 'zap'],
  ['lock', 'shield-check'],
  ['star', 'heart'],
];

export default function HowItWorks() {
  const { t } = useI18n();
  const road = useRef(null);

  useEffect(() => {
    const el = road.current;
    if (!el) return undefined;
    const steps = Array.from(el.querySelectorAll('.road__step'));
    let frame = 0;
    const update = () => {
      frame = 0;
      const r = el.getBoundingClientRect();
      const vh = window.innerHeight;
      const p = Math.max(0, Math.min(1, (vh * 0.85 - r.top) / (r.height + vh * 0.35)));
      el.style.setProperty('--road', p.toFixed(4));
      steps.forEach((s, i) => s.classList.toggle('is-on', p >= i / (steps.length - 1) - 0.02));
    };
    const onScroll = () => { if (!frame) frame = requestAnimationFrame(update); };
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      el.style.setProperty('--road', '1');
      steps.forEach((s) => s.classList.add('is-on'));
      return undefined;
    }
    update();
    window.addEventListener('scroll', onScroll, { passive: true });
    window.addEventListener('resize', onScroll);
    return () => {
      window.removeEventListener('scroll', onScroll);
      window.removeEventListener('resize', onScroll);
      if (frame) cancelAnimationFrame(frame);
    };
  }, []);

  return (
    <section className="section section--glow section--panel section--how">
      <div className="container">
        <div className="section__head section__head--center reveal">
          <div><p className="eyebrow">{t('how.eyebrow')}</p><h2 className="section__title">{t('how.title')}</h2></div>
        </div>
        <div className="road" ref={road}>
          <div className="road__track" aria-hidden="true">
            <div className="road__fill" />
            <div className="road__pet"><Icon name="paw-print" /></div>
          </div>
          <ol className="road__steps">
            {STEPS.map(([ic, chip], i) => (
              <li key={ic} className="road__step">
                <span className="road__dot"><Icon name={ic} /></span>
                <span className="road__num">{t('how.step', { n: i + 1 })}</span>
                <h3>{t(`how.${i + 1}.t`)}</h3>
                <p>{t(`how.${i + 1}.d`)}</p>
                <span className="road__chip"><Icon name={chip} size="xs" />{t(`how.${i + 1}.chip`)}</span>
              </li>
            ))}
          </ol>
        </div>
      </div>
    </section>
  );
}
