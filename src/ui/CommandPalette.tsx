import { useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Dialog } from './components';
import { useApp } from '../app/store';
import { Icon } from './NexusIcon';
interface Command {
  label: string;
  meta: string;
  to: string;
  icon: string;
}
const SECTIONS: Command[] = [
  { label: 'Control outlook', meta: 'Workspace', to: '/', icon: 'orbit' },
  { label: 'Control library', meta: 'Workspace', to: '/controls', icon: 'controls' },
  { label: 'Framework readiness', meta: 'Workspace', to: '/frameworks', icon: 'readiness' },
  { label: 'Requirement crosswalk', meta: 'Workspace', to: '/crosswalk', icon: 'crosswalk' },
  { label: 'Evidence locker', meta: 'Workspace', to: '/evidence', icon: 'evidence' },
  { label: 'Risk register', meta: 'Workspace', to: '/risks', icon: 'risk' },
  { label: 'Compliance calendar', meta: 'Workspace', to: '/calendar', icon: 'calendar' },
  { label: 'Audit requests', meta: 'Workspace', to: '/audit', icon: 'audit' },
  { label: 'Activity log', meta: 'Workspace', to: '/log', icon: 'activity' },
  { label: 'Auditor report', meta: 'Workspace', to: '/report', icon: 'report' },
  { label: 'About this demo', meta: 'Workspace', to: '/about', icon: 'orbit' },
];
export function CommandPalette({ open, onClose }: { open: boolean; onClose: () => void }) {
  const { data } = useApp(),
    navigate = useNavigate();
  const [query, setQuery] = useState(''),
    [selected, setSelected] = useState(0);
  useEffect(() => {
    if (open) {
      setQuery('');
      setSelected(0);
    }
  }, [open]);
  const commands = useMemo(() => {
    const extra: Command[] = data
      ? [
          ...data.controls.map((c) => ({
            label: c.title,
            meta: 'Control · ' + c.id,
            to: '/controls/' + c.id,
            icon: 'controls',
          })),
          ...data.evidence.map((e) => ({
            label: e.title,
            meta: 'Evidence · ' + e.id,
            to: '/evidence?focus=' + e.id,
            icon: 'evidence',
          })),
          ...data.risks.map((r) => ({
            label: r.title,
            meta: 'Risk · ' + r.id,
            to: '/risks?focus=' + r.id,
            icon: 'risk',
          })),
          ...data.requests.map((q) => ({
            label: q.title,
            meta: 'Request · ' + q.id,
            to: '/audit/' + q.id,
            icon: 'audit',
          })),
        ]
      : [];
    const q = query.trim().toLowerCase();
    return (
      q ? [...SECTIONS, ...extra].filter((c) => (c.label + ' ' + c.meta).toLowerCase().includes(q)) : SECTIONS
    ).slice(0, 16);
  }, [data, query]);
  const pick = (i: number) => {
    const command = commands[i];
    if (command) {
      navigate(command.to);
      onClose();
    }
  };
  return (
    <Dialog open={open} onClose={onClose} title="Go to anything" variant="modal">
      <div className="nx-command">
        <label className="nx-command-input">
          <Icon name="search" width="20" height="20" />
          <input
            autoFocus
            aria-label="Search workspace"
            placeholder="Search controls, evidence, risks or pages…"
            value={query}
            onChange={(e) => {
              setQuery(e.target.value);
              setSelected(0);
            }}
            onKeyDown={(e) => {
              if (e.key === 'ArrowDown') {
                e.preventDefault();
                setSelected((v) => Math.max(0, Math.min(commands.length - 1, v + 1)));
              } else if (e.key === 'ArrowUp') {
                e.preventDefault();
                setSelected((v) => Math.max(0, v - 1));
              } else if (e.key === 'Enter') {
                e.preventDefault();
                pick(selected);
              }
            }}
          />
          <kbd>ESC</kbd>
        </label>
        <div className="nx-command-result">
          {commands.map((c, i) => (
            <button
              key={c.to}
              type="button"
              className={i === selected ? 'active' : ''}
              onMouseEnter={() => setSelected(i)}
              onClick={() => pick(i)}
            >
              <Icon name={c.icon} />
              <span>
                <strong>{c.label}</strong>
                <small>{c.meta}</small>
              </span>
              <Icon name="arrow" width="15" height="15" />
            </button>
          ))}
          {commands.length === 0 && <p>No matching records. Try a different keyword.</p>}
        </div>
        <footer>
          <span>
            <kbd>↑</kbd> <kbd>↓</kbd> Navigate
          </span>
          <span>
            <kbd>↵</kbd> Open
          </span>
        </footer>
      </div>
    </Dialog>
  );
}
