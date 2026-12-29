import { useEffect, useId, useRef, type ReactNode } from 'react';
import { person } from '../data/people';
import { FRAMEWORK_META } from '../domain/catalog';
import { findRequirement } from '../domain/catalog';
import type { RequirementState } from '../domain/readiness';
import { STATUS_LABEL, type Freshness } from '../domain/status';
import type { ControlStatus, FrameworkId } from '../domain/types';

export function StatusMark({ status, label = true }: { status: ControlStatus; label?: boolean }) {
  return (
    <span className={`status ${status}`}>
      <span className={`mark ${status}`} aria-hidden="true" />
      {label ? STATUS_LABEL[status] : <span className="sr-only">{STATUS_LABEL[status]}</span>}
    </span>
  );
}

export const REQ_LABEL: Record<RequirementState, string> = {
  met: 'Met',
  partial: 'Partial',
  unmet: 'Not met',
  uncovered: 'No control mapped',
  documented: 'Alternative documented',
  na: 'Out of scope',
};

export function ReqMark({ state }: { state: RequirementState }) {
  return (
    <span className={`status ${state}`}>
      <span className={`mark ${state}`} aria-hidden="true" />
      {REQ_LABEL[state]}
    </span>
  );
}

const FRESH_LABEL: Record<Freshness, string> = {
  fresh: 'Fresh',
  due: 'Due soon',
  stale: 'Stale',
  expired: 'Expired',
};

export function FreshTag({ f }: { f: Freshness }) {
  return <span className={`fresh-tag ${f}`}>{FRESH_LABEL[f]}</span>;
}

export function Person({ id, withTitle = false }: { id: string; withTitle?: boolean }) {
  const p = person(id);
  return (
    <span>
      {p.name}
      {withTitle && p.title ? <span className="faint"> · {p.title}</span> : null}
    </span>
  );
}

export function PageHead({
  kicker,
  title,
  children,
  actions,
}: {
  kicker?: string;
  title: string;
  children?: ReactNode;
  actions?: ReactNode;
}) {
  useEffect(() => {
    document.title = `${title} | Control Tower`;
  }, [title]);
  return (
    <header className="page-head">
      <div>
        {kicker ? <div className="page-kicker">{kicker}</div> : null}
        <h1>{title}</h1>
        {children ? <p>{children}</p> : null}
      </div>
      {actions ? <div className="page-actions">{actions}</div> : null}
    </header>
  );
}

export function Section({
  title,
  meta,
  children,
  id,
}: {
  title: string;
  meta?: ReactNode;
  children: ReactNode;
  id?: string;
}) {
  const hid = useId();
  return (
    <section className="section" aria-labelledby={hid} id={id}>
      <div className="section-head">
        <h2 id={hid}>{title}</h2>
        {meta ? <div className="meta">{meta}</div> : null}
      </div>
      {children}
    </section>
  );
}

export function Empty({ title, children }: { title: string; children?: ReactNode }) {
  return (
    <div className="empty" role="status">
      <strong>{title}</strong>
      {children}
    </div>
  );
}

export function DistBar({
  parts,
  label,
}: {
  parts: Array<{ key: string; value: number; label: string }>;
  label: string;
}) {
  const total = parts.reduce((s, p) => s + p.value, 0) || 1;
  return (
    <div>
      <div
        className="dist"
        role="img"
        aria-label={`${label}: ${parts.map((p) => `${p.value} ${p.label}`).join(', ')}`}
      >
        {parts
          .filter((p) => p.value > 0)
          .map((p) => (
            <span
              key={p.key}
              className={`s-${p.key}`}
              style={{ flexGrow: p.value / total }}
              title={`${p.value} ${p.label}`}
            />
          ))}
      </div>
    </div>
  );
}

/** Citation chip for a framework requirement, with HIPAA R/A designation. */
export function Cite({ framework, id, hit = false }: { framework: FrameworkId; id: string; hit?: boolean }) {
  const req = findRequirement(framework, id);
  return (
    <span
      className={`cite${hit ? ' hit' : ''}`}
      title={req ? `${FRAMEWORK_META[framework].short} ${id}: ${req.title}` : id}
    >
      {id}
      {req?.hipaa ? <span className={`ra ${req.hipaa === 'R' ? 'r' : ''}`}>{req.hipaa}</span> : null}
    </span>
  );
}

/** Accessible wrapper around the native <dialog> element: focus trap, Escape to close, backdrop click. */
export function Dialog({
  open,
  onClose,
  title,
  kicker,
  children,
  variant = 'drawer',
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  kicker?: string;
  children: ReactNode;
  variant?: 'drawer' | 'modal';
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const hid = useId();
  useEffect(() => {
    const d = ref.current;
    if (!d) return;
    if (open && !d.open) d.showModal();
    if (!open && d.open) d.close();
  }, [open]);
  return (
    <dialog
      ref={ref}
      className={variant}
      aria-labelledby={hid}
      onClose={onClose}
      onClick={(e) => {
        if (e.target === ref.current) onClose();
      }}
    >
      {open ? (
        <>
          <div className="dlg-head">
            <div>
              {kicker ? <div className="page-kicker">{kicker}</div> : null}
              <h2 id={hid}>{title}</h2>
            </div>
            <button type="button" className="btn ghost small" onClick={onClose}>
              Close
            </button>
          </div>
          <div className="dlg-body">{children}</div>
        </>
      ) : null}
    </dialog>
  );
}

export function Segmented<T extends string>({
  value,
  options,
  onChange,
  label,
}: {
  value: T;
  options: Array<{ value: T; label: string }>;
  onChange: (v: T) => void;
  label: string;
}) {
  return (
    <div className="segmented" role="group" aria-label={label}>
      {options.map((o) => (
        <button
          key={o.value}
          type="button"
          aria-pressed={o.value === value}
          onClick={() => onChange(o.value)}
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}

export function downloadBlob(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}
