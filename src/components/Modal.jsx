/* Dialog shell shared by the home page (.pp-modal) and the dashboard (.dash-modal).
   Always mounted so the CSS open/close transition plays; `open` toggles .is-open.
   Closes on backdrop click, on any [data-close] element and on Escape.
   Rendered straight into <body> (a portal): a dialog opened from inside an animated / transformed block would
   otherwise be centred on that block instead of the screen and its top could end up off-screen. */
import { useEffect, useRef } from 'react';
import { createPortal } from 'react-dom';

export default function Modal({ open, onClose, base = 'dash-modal', labelledBy, panelAs: Panel = 'div', panelClass = '', panelProps = {}, children }) {
  const panelRef = useRef(null);
  const lastFocus = useRef(null);
  const closeRef = useRef(onClose);
  closeRef.current = onClose; // latest handler without re-running the open effect on every render

  useEffect(() => {
    if (!open) return undefined;
    lastFocus.current = document.activeElement;
    document.body.style.overflow = 'hidden';
    const id = setTimeout(() => panelRef.current?.focus({ preventScroll: true }), 50);
    const onKey = (e) => { if (e.key === 'Escape') closeRef.current(); };
    document.addEventListener('keydown', onKey);
    return () => {
      clearTimeout(id);
      document.removeEventListener('keydown', onKey);
      document.body.style.overflow = '';
      lastFocus.current?.focus?.();
    };
  }, [open]);

  return createPortal(
    <div
      className={`${base}${open ? ' is-open' : ''}`}
      role="dialog" aria-modal="true" aria-labelledby={labelledBy} aria-hidden={!open}
      onClick={(e) => { if (e.target === e.currentTarget || e.target.closest('[data-close]')) onClose(); }}
    >
      <Panel ref={panelRef} tabIndex={-1} className={`${base}__panel ${panelClass}`.trim()} {...panelProps}>
        {children}
      </Panel>
    </div>,
    document.body,
  );
}
