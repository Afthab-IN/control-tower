import { useEffect, useState } from 'react';
import { NavLink, Outlet, useLocation } from 'react-router-dom';
import { PEOPLE, person } from '../data/people';
import { bus } from '../data/sync';
import { formatDate } from '../domain/dates';
import { ROLE_LABEL } from '../domain/permissions';
import type { Role } from '../domain/types';
import { Dialog } from '../ui/components';
import { useApp } from './store';
import { Icon } from '../ui/NexusIcon';
import { CommandPalette } from '../ui/CommandPalette';
const NAV_ICONS: Record<string, string> = {
  '/': 'orbit',
  '/controls': 'controls',
  '/frameworks': 'readiness',
  '/crosswalk': 'crosswalk',
  '/evidence': 'evidence',
  '/risks': 'risk',
  '/calendar': 'calendar',
  '/audit': 'audit',
  '/log': 'activity',
  '/report': 'report',
};

const NAV: Array<{
  group: string;
  items: Array<{
    to: string;
    label: string;
    count?: 'controls' | 'evidence' | 'risks' | 'requests' | 'gaps';
  }>;
}> = [
  {
    group: 'Program',
    items: [
      { to: '/', label: 'Outlook' },
      { to: '/controls', label: 'Controls', count: 'controls' },
      { to: '/frameworks', label: 'Readiness', count: 'gaps' },
      { to: '/crosswalk', label: 'Crosswalk' },
    ],
  },
  {
    group: 'Operate',
    items: [
      { to: '/evidence', label: 'Evidence locker', count: 'evidence' },
      { to: '/risks', label: 'Risk register', count: 'risks' },
      { to: '/calendar', label: 'Calendar' },
    ],
  },
  {
    group: 'Audit',
    items: [
      { to: '/audit', label: 'Audit requests', count: 'requests' },
      { to: '/log', label: 'Activity log' },
      { to: '/report', label: 'Auditor report' },
    ],
  },
];

const AS_OF = [
  { v: 0, l: 'Today' },
  { v: 30, l: '+30 days' },
  { v: 60, l: '+60 days' },
  { v: 90, l: '+90 days' },
];

export function Shell() {
  const app = useApp();
  const { data, session, setSession, asOfOffset, setAsOfOffset, today, gaps, toasts, dismissToast, status } =
    app;
  const [menuOpen, setMenuOpen] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [commandOpen, setCommandOpen] = useState(false);
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setCommandOpen((v) => !v);
      }
    };
    window.addEventListener('keydown', key);
    return () => window.removeEventListener('keydown', key);
  }, []);
  const [confirmReset, setConfirmReset] = useState(false);
  const loc = useLocation();

  useEffect(() => {
    setMenuOpen(false);
    setSettingsOpen(false);
    document.getElementById('main')?.focus({ preventScroll: true });
    window.scrollTo(0, 0);
  }, [loc.pathname]);

  const counts = {
    controls: data ? `${data.controls.length}` : '',
    evidence: data ? `${data.evidence.length}` : '',
    risks: data ? `${data.risks.length}` : '',
    requests: data
      ? `${data.requests.filter((r) => r.status === 'open' || r.status === 'returned').length} open`
      : '',
    gaps: data ? `${gaps.length} gaps` : '',
  };
  const options = PEOPLE.flatMap((p) => p.roles.map((r) => ({ key: `${r}:${p.id}`, role: r, p })));
  const order: Role[] = ['admin', 'owner', 'auditor'];

  return (
    <div
      className={`shell meridian-shell signal-shell${loc.pathname === '/' ? ' meridian-home signal-home' : ''}`}
    >
      <a
        className="skip-link"
        href="#main"
        onClick={(e) => {
          e.preventDefault();
          document.getElementById('main')?.focus();
        }}
      >
        Skip to content
      </a>
      <header className="bar">
        <NavLink to="/" className="brand" aria-label="Control Tower home">
          <span className="brand-mark" aria-hidden="true">
            <svg viewBox="0 0 32 32" fill="none">
              <path
                d="M3 23h7l7-15 5 9h7M3 28h11l5-10 4 5h6"
                stroke="currentColor"
                strokeWidth="2.8"
                strokeLinejoin="round"
                strokeLinecap="round"
              />
              <circle cx="17" cy="8" r="2.5" fill="currentColor" />
            </svg>
          </span>
          <span className="brand-name">
            signal<span className="brand-org">Control Tower</span>
          </span>
        </NavLink>
        <div className="bar-mid">
          <button
            type="button"
            className="nx-global-search"
            aria-label="Search workspace"
            onClick={() => setCommandOpen(true)}
          >
            <Icon name="search" width="16" height="16" />
            <span>Search workspace</span>
            <kbd>⌘ K</kbd>
          </button>
          <div className="asof">
            <label className="asof-label label" htmlFor="asof">
              As of
            </label>
            <select
              id="asof"
              className="select bare"
              value={asOfOffset}
              onChange={(e) => setAsOfOffset(Number(e.target.value))}
            >
              {[
                ...AS_OF,
                ...(AS_OF.some((o) => o.v === asOfOffset)
                  ? []
                  : [{ v: asOfOffset, l: `+${asOfOffset} days` }]),
              ].map((o) => (
                <option key={o.v} value={o.v}>
                  {o.l}
                </option>
              ))}
            </select>
            {asOfOffset ? (
              <span className="asof-flag" title="Statuses are computed for a future date">
                {formatDate(today)}
              </span>
            ) : null}
          </div>
          <span className="sync" title="Changes made in other tabs of this browser appear here live">
            <span className={`sync-dot${bus.supported ? '' : ' off'}`} aria-hidden="true" />
            {bus.supported ? 'Local sync' : 'Offline'}
          </span>
        </div>
        <div className="bar-right">
          <button
            type="button"
            className="btn small menu-btn"
            aria-expanded={menuOpen}
            aria-controls="rail"
            onClick={() => setMenuOpen((o) => !o)}
          >
            Menu
          </button>
          <div className="role-switch">
            <label className="label" htmlFor="role">
              Acting as
            </label>
            <select
              id="role"
              className="select"
              value={`${session.role}:${session.personId}`}
              onChange={(e) => {
                const [role, pid] = e.target.value.split(':') as [Role, string];
                setSession({ role, personId: pid });
              }}
            >
              {order.map((r) => (
                <optgroup key={r} label={ROLE_LABEL[r]}>
                  {options
                    .filter((o) => o.role === r)
                    .map((o) => (
                      <option key={o.key} value={o.key}>
                        {o.p.name}
                      </option>
                    ))}
                </optgroup>
              ))}
            </select>
          </div>
        </div>
      </header>

      <nav id="rail" className={`meridian-nav${menuOpen ? ' is-open' : ''}`} aria-label="Workspace sections">
        <div className="meridian-tabs">
          {NAV.map((g) => (
            <div className="signal-nav-group" key={g.group}>
              <div className="signal-nav-label">{g.group}</div>
              {g.items.map((i) => (
                <NavLink key={i.to} to={i.to} end={i.to === '/'}>
                  <Icon name={NAV_ICONS[i.to] ?? 'orbit'} width="16" height="16" />
                  <span>{i.label}</span>
                  {i.to === '/frameworks' && counts.gaps ? (
                    <span className="nav-gap">{gaps.length}</span>
                  ) : null}
                  {i.to === '/audit' && counts.requests ? (
                    <span className="nav-gap">
                      {data?.requests.filter((r) => r.status === 'open' || r.status === 'returned').length}
                    </span>
                  ) : null}
                </NavLink>
              ))}
            </div>
          ))}
        </div>
        <div className="meridian-config">
          <button
            aria-expanded={settingsOpen}
            onClick={() => setSettingsOpen((v) => !v)}
            aria-label="Workspace settings"
            className="settings-button"
          >
            <Icon name="user" width="16" height="16" />
            <span>Settings</span>
          </button>
          {settingsOpen && (
            <div className="settings-pop">
              <strong>{person(session.personId).name}</strong>
              <small>{ROLE_LABEL[session.role]} · Demo workspace</small>
              <a href={'/audit?as=auditor'} target="_blank" rel="noopener">
                Open auditor view <Icon name="external" width="13" height="13" />
              </a>
              <NavLink to="/about">How this works</NavLink>
              {session.role === 'admin' && (
                <button
                  onClick={() => {
                    setSettingsOpen(false);
                    setConfirmReset(true);
                  }}
                >
                  Reset demo data
                </button>
              )}
            </div>
          )}
        </div>
      </nav>

      <main id="main" className="main" tabIndex={-1}>
        {status === 'loading' ? (
          <div className="skeleton" aria-busy="true" aria-label="Loading workspace">
            <div />
            <div />
            <div />
          </div>
        ) : status === 'error' ? (
          <div className="empty" role="alert">
            <strong>The workspace could not be opened.</strong>
            <span>{app.error}</span>
            <span>
              This app stores its data in your browser (IndexedDB). Private browsing modes sometimes block it.
            </span>
          </div>
        ) : (
          <div className="meridian-route" key={loc.pathname}>
            <Outlet />
          </div>
        )}
      </main>

      <CommandPalette open={commandOpen} onClose={() => setCommandOpen(false)} />
      <Dialog
        open={confirmReset}
        onClose={() => setConfirmReset(false)}
        title="Reset demo data?"
        variant="modal"
      >
        <p>
          This replaces everything in this browser with the original Cedarline Health dataset: evidence you
          added, files, tests, requests and the activity log. Other open tabs will update too.
        </p>
        <div className="form-actions">
          <button type="button" className="btn" onClick={() => setConfirmReset(false)}>
            Cancel
          </button>
          <button
            type="button"
            className="btn danger"
            onClick={async () => {
              if (await app.run(() => app.repo.reset(session), 'Demo data reset.')) setConfirmReset(false);
            }}
          >
            Reset data
          </button>
        </div>
      </Dialog>

      <div className="toasts" aria-live="polite" aria-atomic="false">
        {toasts.map((t) => (
          <div key={t.id} className={`toast ${t.tone}`} role={t.tone === 'error' ? 'alert' : 'status'}>
            <span>{t.text}</span>
            <button type="button" onClick={() => dismissToast(t.id)}>
              Dismiss
            </button>
          </div>
        ))}
      </div>
    </div>
  );
}
