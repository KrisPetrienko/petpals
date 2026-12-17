/* Top-bar account button: photo + name opens a menu — a small card of the account (photo, name, rating / status) and
   the account's places ([my cabinet], [extra: e.g. a sitter's "My listing"], profile, password), each with a hint of
   what is there; log out at the bottom, apart.
   onCabinet: shows "My cabinet" (home page) · onLogout: what happens after signing out (default: the login page)
   extra: [[key, icon, label, onClick, hint?]] · status: { on, label } — pros: "Accepting orders" / hidden from search */
import { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useI18n } from '../i18n/I18nProvider.jsx';
import { signOut } from '../lib/users.js';
import Icon from './Icon.jsx';
import '../styles/account-menu.css';

export default function UserMenu({ img, name, sub, profileLabel = null, onProfile, onPassword, onCabinet, onLogout, extra = [], status = null }) {
  const { t } = useI18n();
  const navigate = useNavigate();
  const [open, setOpen] = useState(false);
  const ref = useRef(null);
  const btnRef = useRef(null);

  useEffect(() => {
    if (!open) return undefined;
    const onClick = (e) => { if (!ref.current?.contains(e.target)) setOpen(false); };
    const onKey = (e) => { if (e.key === 'Escape') { setOpen(false); btnRef.current?.focus(); } };
    document.addEventListener('click', onClick);
    document.addEventListener('keydown', onKey);
    return () => { document.removeEventListener('click', onClick); document.removeEventListener('keydown', onKey); };
  }, [open]);

  const run = (fn) => () => { setOpen(false); fn(); };
  // a rating line ("★ 4.8 · 5 reviews") is gold, any other second line ("Pet owner") is quiet grey
  const subTone = String(sub || '').startsWith('★') ? '' : 'is-muted';
  const logout = () => { signOut(); if (onLogout) onLogout(); else navigate('/login'); };
  const items = [
    onCabinet && ['cabinet', 'layout-dashboard', t('acc.cabinet'), onCabinet, t('acc.menu.cabinetD')],
    ...extra,
    ['profile', 'user-round', t(profileLabel || 'acc.profile'), onProfile, t(profileLabel ? 'acc.menu.accountD' : 'acc.menu.profileD')],
    ['password', 'key-round', t('acc.password'), onPassword, t('acc.menu.passD')],
  ].filter(Boolean);

  return (
    <div className="dash-bell user-menu" ref={ref}>
      {/* the button: photo in a ring (+ a pros' status dot: accepting orders / hidden), name, rating, a chevron */}
      <button ref={btnRef} type="button" className={`dash-user um-btn${open ? ' is-open' : ''}`} aria-haspopup="menu" aria-expanded={open} aria-label={t('acc.menu')} onClick={() => setOpen((x) => !x)}>
        <span className="um-btn__ava">
          <img src={img} alt="" />
          {status && <i className={`um-btn__dot${status.on ? ' is-on' : ''}`} title={status.label} />}
        </span>
        <span className="pro-who um-btn__who"><b>{name}</b>{sub && <small className={subTone}>{sub}</small>}</span>
        <span className="um-btn__chev"><Icon name="chevron-down" size="xs" className={`user-menu__chev${open ? ' is-open' : ''}`} /></span>
      </button>
      <div className="card card--line dash-menu user-menu__list" role="menu" hidden={!open}>
        <div className="user-menu__head">
          <img src={img} alt="" />
          <div>
            <b>{name}</b>
            {sub && <small className={`user-menu__sub ${subTone}`}>{sub}</small>}
            {status && <span className={`user-menu__status${status.on ? ' is-on' : ''}`}><i />{status.label}</span>}
          </div>
        </div>
        <div className="user-menu__items">
          {items.map(([key, icon, label, onClick, hint]) => (
            <button key={key} type="button" role="menuitem" className="user-menu__item" onClick={run(onClick)}>
              <span className="user-menu__ico"><Icon name={icon} size="sm" /></span>
              <span className="user-menu__txt"><b>{label}</b>{hint && <small>{hint}</small>}</span>
              <Icon name="chevron-right" size="xs" className="user-menu__go" />
            </button>
          ))}
        </div>
        <button type="button" role="menuitem" className="user-menu__item user-menu__out" onClick={run(logout)}>
          <span className="user-menu__ico"><Icon name="log-out" size="sm" /></span>
          <span className="user-menu__txt"><b>{t('acc.logout')}</b></span>
        </button>
      </div>
    </div>
  );
}
