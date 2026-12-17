/* Scroll-in effect for .reveal elements (adds .is-in when visible, honours data-delay).
   Runs after every render so elements added later are picked up too; each run owns its
   observer and disconnects it on cleanup (safe with React StrictMode's double effects). */
import { useEffect } from 'react';

export default function useReveal() {
  useEffect(() => {
    const els = Array.from(document.querySelectorAll('.reveal:not(.is-in)'));
    if (!els.length) return undefined;
    if (!('IntersectionObserver' in window)) { els.forEach((el) => el.classList.add('is-in')); return undefined; }
    const io = new IntersectionObserver((entries) => entries.forEach((entry) => {
      if (!entry.isIntersecting) return;
      const el = entry.target;
      const delay = Number(el.dataset.delay || 0);
      el.style.transitionDelay = delay + 'ms';
      el.classList.add('is-in');
      // drop the stagger delay afterwards so hover effects stay instant
      setTimeout(() => { el.style.transitionDelay = ''; }, delay + 750);
      io.unobserve(el);
    }), { threshold: 0.1 });
    els.forEach((el) => io.observe(el));
    return () => io.disconnect();
  });
}
