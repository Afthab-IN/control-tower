import { useEffect, useState } from 'react';
import { NavLink, Outlet, useLocation } from 'react-router-dom';
import { PEOPLE, person } from '../data/people';
import { bus } from '../data/sync';
import { formatDate } from '../domain/dates';
import { ROLE_LABEL } from '../domain/permissions';
import type { Role } from '../domain/types';
import { Dialog } from '../ui/components';
import { useApp } from './store';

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
      { to: '/', label: 'Overview' },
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
  const {
    data,
    session,
    setSession,
    asOfOffset,
    setAsOfOffset,
    today,
    evals,
    gaps,
    toasts,
    dismissToast,
    status,
  } = app;
  const [menuOpen, setMenuOpen] = useState(false);
  const [confirmReset, setConfirmReset] = useState(false);
  const loc = useLocation();

  useEffect(() => {
    setMenuOpen(false);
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
  const alertKeys = new Set<string>();
  if (data && data.requests.some((r) => r.status !== 'accepted' && r.dueAt < today))
    alertKeys.add('requests');
  if ([...evals.values()].some((e) => e.status === 'not_implemented')) alertKeys.add('gaps');

  const options = PEOPLE.flatMap((p) => p.roles.map((r) => ({ key: `${r}:${p.id}`, role: r, p })));
  const order: Role[] = ['admin', 'owner', 'auditor'];

  return (
    <div className="shell">
      <a className="skip-link" href="#main">
        Skip to content
      </a>
      <header className="bar">
        <NavLink to="/" className="brand" aria-label="Control Tower home">
          <span className="brand-mark" aria-hidden="true" />
          <span className="brand-name">Control Tower</span>
          <span className="brand-org">Cedarline Health</span>
        </NavLink>
        <div className="bar-mid">
          <div className="asof">
            <label className="asof-label label" htmlFor="asof">
              View as of
            </label>
            <select
              id="asof"
              className="select bare"
              value={asOfOffset}
              onChange={(e) => setAsOfOffset(Number(e.target.value))}
            >
              {AS_OF.map((o) => (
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
            {bus.supported ? 'Live sync on' : 'Live sync unavailable'}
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

      <aside id="rail" className={`rail${menuOpen ? ' open' : ''}`} aria-label="Sections">
        <nav>
          {NAV.map((g) => (
            <div key={g.group}>
              <div className="rail-group">{g.group}</div>
              <ul>
                {g.items.map((i) => (
                  <li key={i.to}>
                    <NavLink to={i.to} end={i.to === '/'}>
                      <span>{i.label}</span>
                      {i.count ? (
                        <span className={`rail-count${alertKeys.has(i.count) ? ' alert' : ''}`}>
                          {counts[i.count]}
                        </span>
                      ) : null}
                    </NavLink>
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </nav>
        <div className="rail-foot">
          <div>
            <div className="label">Signed in as</div>
            <div>{person(session.personId).name}</div>
            <div className="faint">{ROLE_LABEL[session.role]}</div>
          </div>
          <a href="/audit?as=auditor" target="_blank" rel="noopener">
            Open auditor view in a new tab
          </a>
          <NavLink to="/about">How this works</NavLink>
          {session.role === 'admin' ? (
            <button
              type="button"
              className="linkish"
              style={{ justifySelf: 'start' }}
              onClick={() => setConfirmReset(true)}
            >
              Reset demo data
            </button>
          ) : null}
        </div>
      </aside>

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
          <Outlet />
        )}
      </main>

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
