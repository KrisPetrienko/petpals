/* Top-bar search across providers (name or personal code), conversations, pets, requests and payments.
   ⌘K / Ctrl+K focuses it; ↑/↓ choose, Enter opens, Esc closes. */
import { useEffect, useMemo, useRef, useState } from 'react';
import Icon from '../../components/Icon.jsx';
import { SERVICES, tabOf } from './data.js';
import { sitterOf, useDash, useFmt } from './shared.jsx';
import { proByCode } from '../../lib/pros.js';
import { speciesName } from '../../lib/utils.js';

const norm = (s) => String(s ?? '').toLowerCase();

/* Text with the first match of q wrapped in <mark> */
function Hl({ text, q }) {
  const s = String(text ?? '');
  const i = norm(s).indexOf(q);
  if (!q || i < 0) return s;
  return <>{s.slice(0, i)}<mark>{s.slice(i, i + q.length)}</mark>{s.slice(i + q.length)}</>;
}

/* build(q, f, d) → [[groupTitle, items]] replaces the owner-dashboard groups; placeholderKey sets the input hint */
export default function GlobalSearch({ build, placeholderKey = 'dash.search' }) {
  const f = useFmt();
  const d = useDash();
  const [query, setQuery] = useState('');
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(-1);
  const wrapRef = useRef(null);
  const inputRef = useRef(null);
  const menuRef = useRef(null);
  const q = norm(query.trim());

  const groups = useMemo(() => {
    if (!q) return [];
    if (build) return build(q, f, d);
    const out = [];
    const convCtx = (c) => {
      const r = d.requests.find((x) => x.id === c.reqId);
      return r ? `${f.svcName(r.svc)} · ${r.pet} · ${f.dateRange(r.from, r.to)}` : '';
    };

    // Providers: a personal code (JAKE-482) finds exactly that person (anyone on PetPals); by name / kind only MY providers
    // (favourites + the ones I booked or chatted with, d.myPros) — strangers are found on the home page search, by distance
    const byCode = proByCode(q);
    const favs = d.favs || [];
    const pros = (byCode ? [byCode] : (d.myPros || []).filter((p) => [p.name, p.aka, f.t('prole.' + p.roleKey)].map(norm).join(' ').includes(q)))
      .sort((a, b) => favs.includes(b.slug) - favs.includes(a.slug))
      .slice(0, 5)
      .map((p) => ({
        key: 's' + p.slug, icon: favs.includes(p.slug) ? 'heart' : 'user-round', tile: 'tile--secondary', title: p.name,
        sub: [byCode ? f.t('dash.pro.codeIs', { code: p.code }) : f.t('prole.' + p.roleKey), '★ ' + f.rating(p.rating), f.priceLabel(p.price)].join(' · '),
        run: () => d.openProfile({ slug: p.slug }),
      }));
    if (pros.length) out.push([f.t(byCode ? 'dash.search.byCode' : 'dash.search.pros'), pros]);

    const conv = d.convs.map((c) => {
      const hit = [...c.msgs].reverse().find((m) => norm(m[1]).includes(q));
      const ctx = convCtx(c);
      const nameHit = norm(c.name).includes(q);
      if (!nameHit && !norm(ctx).includes(q) && !hit) return null;
      return { key: 'c' + c.id, icon: 'message-circle', tile: 'tile--accent', title: c.name, sub: hit && !nameHit ? hit[1] : ctx,
        run: () => { d.go('messages'); d.openConv(c.id); } };
    }).filter(Boolean);
    if (conv.length) out.push([f.t('dash.nav.messages'), conv]);

    const pet = d.pets.map((p, i) => {
      const hay = [p.name, p.breed, speciesName(f.t, p), p.health, p.care, p.vet].map(norm).join(' ');
      if (!hay.includes(q)) return null;
      return { key: 'p' + i, icon: 'paw-print', tile: 'tile--secondary', title: p.name, sub: f.petLine(p),
        run: () => { d.go('pets'); d.setScrollPet({ i }); } };
    }).filter(Boolean);
    if (pet.length) out.push([f.t('dash.nav.pets'), pet]);

    const req = d.requests.map((r) => {
      const sitter = sitterOf(r)?.name || '';
      const hay = [f.svcName(r.svc), r.pet, sitter, f.statusLabel(r)].map(norm).join(' ');
      if (!hay.includes(q)) return null;
      return { key: 'r' + r.id, icon: SERVICES[r.svc].icon, tile: 'tile--muted', title: `${f.svcName(r.svc)} · ${r.pet}`,
        sub: [f.dateRange(r.from, r.to), sitter, f.statusLabel(r)].filter(Boolean).join(' · '),
        run: () => { d.go('requests'); d.setReqTab(tabOf(r)); } };
    }).filter(Boolean);
    if (req.length) out.push([f.t('dash.nav.requests'), req]);

    const pay = d.payHistory.map(([date, svc, who, method, amount, st], i) => {
      const hay = [f.svcName(svc), who, method, f.money2(amount), f.t('dash.pay.st.' + st)].map(norm).join(' ');
      if (!hay.includes(q)) return null;
      return { key: 'y' + i, icon: 'credit-card', tile: 'tile--muted', title: `${f.svcName(svc)} · ${who}`,
        sub: `${f.shortDate(date)} · ${method} · ${f.money2(amount)}`, run: () => d.go('payments') };
    }).filter(Boolean);
    if (pay.length) out.push([f.t('dash.nav.payments'), pay]);
    return out;
  }, [q, d, f, build]);

  const items = groups.flatMap(([, list]) => list);
  const shown = open && !!q;

  // Close on outside click; ⌘K / Ctrl+K focuses
  useEffect(() => {
    const onClick = (e) => { if (!wrapRef.current?.contains(e.target)) setOpen(false); };
    const onKey = (e) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') { e.preventDefault(); inputRef.current?.focus(); inputRef.current?.select(); }
    };
    document.addEventListener('click', onClick);
    document.addEventListener('keydown', onKey);
    return () => { document.removeEventListener('click', onClick); document.removeEventListener('keydown', onKey); };
  }, []);

  useEffect(() => { setActive(-1); }, [q]);
  useEffect(() => {
    if (active >= 0) menuRef.current?.querySelector(`[data-sr="${active}"]`)?.scrollIntoView({ block: 'nearest' });
  }, [active]);

  function pick(i) {
    const it = items[i];
    if (!it) return;
    setOpen(false);
    setQuery('');
    inputRef.current?.blur();
    it.run();
  }

  function onKeyDown(e) {
    if (e.key === 'ArrowDown') { e.preventDefault(); setOpen(true); if (items.length) setActive((a) => (a + 1) % items.length); }
    else if (e.key === 'ArrowUp') { e.preventDefault(); if (items.length) setActive((a) => (a - 1 + items.length) % items.length); }
    else if (e.key === 'Enter') { e.preventDefault(); pick(active >= 0 ? active : 0); }
    else if (e.key === 'Escape') { setOpen(false); inputRef.current?.blur(); }
  }

  let n = 0;
  return (
    <div className="dash-search" ref={wrapRef}>
      <div className="field field--pill">
        <Icon name="search" size="sm" />
        <div className="field__body">
          <input ref={inputRef} type="search" autoComplete="off" role="combobox" aria-expanded={shown} aria-controls="searchMenu" aria-autocomplete="list"
            placeholder={f.t(placeholderKey)} aria-label={f.t(placeholderKey)} value={query}
            onChange={(e) => { setQuery(e.target.value); setOpen(true); }} onFocus={() => setOpen(true)} onKeyDown={onKeyDown} />
        </div>
        <kbd className="dash-kbd">⌘K</kbd>
      </div>
      <div id="searchMenu" ref={menuRef} className="card card--line dash-menu dash-search__menu" role="listbox" hidden={!shown}
        onMouseDown={(e) => e.preventDefault() /* keep input focus while clicking a result */}>
        {groups.length ? groups.map(([title, list]) => (
          <div key={title}>
            <p className="dash-menu__title">{title}</p>
            {list.map((it) => {
              const idx = n++;
              return (
                <button key={it.key} type="button" className={`dash-notif${idx === active ? ' is-active' : ''}`} role="option" aria-selected={idx === active}
                  data-sr={idx} onClick={() => pick(idx)}>
                  <span className={`tile ${it.tile}`}><Icon name={it.icon} size="sm" /></span>
                  <span><span><Hl text={it.title} q={q} /></span><small><Hl text={it.sub} q={q} /></small></span>
                </button>
              );
            })}
          </div>
        )) : <p className="dash-search__empty">{f.t('dash.search.none', { q: query.trim() })}</p>}
      </div>
    </div>
  );
}
