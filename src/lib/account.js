/* Account data of one person (by account id, see lib/users.js).
   No backend yet: profile, photo, notification settings, payout account and the password are kept in localStorage
   (`petpals:account:<id>`). The password is never stored in clear text, only as a demo hash —
   real authentication must happen on the server. */
import { useCallback, useState } from 'react';
import { readPayout } from './payout.js';
import { ls, initialsAvatar } from './utils.js';

const key = (id) => `petpals:account:${id}`;
/* Password for demo accounts that were not created through the sign-up form */
export const DEMO_PASSWORD = 'petpals2026';

export const passHash = (s) => {
  let h = 5381;
  for (const c of String(s)) h = ((h * 33) ^ c.codePointAt(0)) >>> 0;
  return 'h' + h.toString(36);
};
export const passScore = (v) => {
  let s = 0;
  if (v.length >= 8) s++;
  if (/[a-z]/.test(v) && /[A-Z]/.test(v)) s++;
  if (/\d/.test(v)) s++;
  if (/[^A-Za-z0-9]/.test(v) || v.length >= 12) s++;
  return s;
};

export const readAccount = (role) => ls.get(key(role), {});
/* Merge into the stored account (used by sign-up) */
export const writeAccount = (role, patch) => {
  const cur = readAccount(role);
  ls.set(key(role), { ...cur, ...patch, profile: { ...(cur.profile || {}), ...(patch.profile || {}) } });
};

export const DEFAULT_NOTIF = { email: true, sms: false, push: true, news: false };

export function useAccount(role, defaults) {
  const [acc, setAcc] = useState(() => {
    const s = readAccount(role);
    return {
      profile: { ...defaults.profile, ...(s.profile || {}) },
      avatar: s.avatar || defaults.avatar || '',
      notif: { ...DEFAULT_NOTIF, ...(s.notif || {}) },
      payout: readPayout(s), // providers: where earnings go (see lib/payout.js)
      hasPass: !!s.pass,
      changed: s.passChanged || null,
    };
  });
  const save = useCallback((patch) => {
    setAcc((a) => ({ ...a, ...patch }));
    const { hasPass, changed, ...rest } = patch; // eslint-disable-line no-unused-vars
    writeAccount(role, rest);
  }, [role]);

  return {
    ...acc,
    // no photo yet → the initials, never a stock photo of someone else
    avatar: acc.avatar || initialsAvatar(acc.profile.first, acc.profile.last),
    setProfile: (profile) => save({ profile }),
    setAvatar: (avatar) => save({ avatar }),
    setNotif: (notif) => save({ notif }),
    setPayout: (payout) => save({ payout, bank: undefined }), // `bank` = pre-choice format, dropped on save
    checkPassword: (p) => {
      const s = readAccount(role);
      return s.pass ? s.pass === passHash(p) : p === DEMO_PASSWORD;
    },
    setPassword: (p) => {
      const when = new Date().toISOString();
      writeAccount(role, { pass: passHash(p), passChanged: when });
      setAcc((a) => ({ ...a, hasPass: true, changed: when }));
    },
  };
}
