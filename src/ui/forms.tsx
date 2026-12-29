import { useId, useRef, useState, type FormEvent } from 'react';
import { useData } from '../app/store';
import { person } from '../data/people';
import { can } from '../domain/permissions';
import { addDays, formatDate } from '../domain/dates';
import { ALLOWED_TYPES, formatBytes, MAX_FILE_BYTES } from '../domain/files';
import type { CommentTarget, Control, Evidence, EvidenceType, TestResult } from '../domain/types';
import { Dialog, downloadBlob } from './components';

export const EVIDENCE_TYPES: Array<{ v: EvidenceType; l: string }> = [
  { v: 'screenshot', l: 'Screenshot' },
  { v: 'config', l: 'Configuration export' },
  { v: 'policy', l: 'Policy or document' },
  { v: 'log', l: 'Log sample' },
  { v: 'ticket', l: 'Ticket' },
];

export const TYPE_LABEL: Record<EvidenceType, string> = Object.fromEntries(
  EVIDENCE_TYPES.map((t) => [t.v, t.l]),
) as Record<EvidenceType, string>;

const REFRESH_PRESETS = [
  { v: 30, l: 'Monthly (30 days)' },
  { v: 90, l: 'Quarterly (90 days)' },
  { v: 182, l: 'Semiannual (182 days)' },
  { v: 365, l: 'Annual (365 days)' },
];

/** Add evidence. Control choices are limited to what the current role may attach to. */
export function EvidenceDialog({
  open,
  onClose,
  presetControlId,
}: {
  open: boolean;
  onClose: () => void;
  presetControlId?: string;
}) {
  const { data, session, repo, run, today } = useData();
  const allowedControls = data.controls.filter(
    (c) => c.applicable && can(session, { type: 'evidence.create', controls: [c] }).allowed,
  );
  const [title, setTitle] = useState('');
  const [type, setType] = useState<EvidenceType>('screenshot');
  const [controlIds, setControlIds] = useState<string[]>(presetControlId ? [presetControlId] : []);
  const [collectedAt, setCollectedAt] = useState(today);
  const [refreshDays, setRefreshDays] = useState(90);
  const [expiresAt, setExpiresAt] = useState('');
  const [source, setSource] = useState('');
  const [notes, setNotes] = useState('');
  const [file, setFile] = useState<File | null>(null);
  const [busy, setBusy] = useState(false);

  async function submit(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    let createdId = '';
    const ok = await run(async () => {
      const ev = await repo.addEvidence(session, {
        title,
        type,
        controlIds,
        collectedAt,
        refreshDays,
        ...(expiresAt ? { expiresAt } : {}),
        source,
        notes,
      });
      createdId = ev.id;
      if (file) await repo.attachFile(session, ev.id, file);
    }, 'Evidence added.');
    setBusy(false);
    if (ok && createdId) {
      setTitle('');
      setFile(null);
      setNotes('');
      onClose();
    }
  }

  return (
    <Dialog open={open} onClose={onClose} title="Add evidence" kicker="Evidence locker">
      {allowedControls.length === 0 ? (
        <p className="note alert">
          Your current role cannot add evidence.{' '}
          {session.role === 'auditor' ? 'Auditors raise requests instead.' : ''}
        </p>
      ) : (
        <form onSubmit={submit} className="form-grid">
          <label className="field full">
            <span>Title</span>
            <input
              className="input"
              required
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="Q4 access review sign-off"
            />
          </label>
          <label className="field">
            <span>Type</span>
            <select className="select" value={type} onChange={(e) => setType(e.target.value as EvidenceType)}>
              {EVIDENCE_TYPES.map((t) => (
                <option key={t.v} value={t.v}>
                  {t.l}
                </option>
              ))}
            </select>
          </label>
          <label className="field">
            <span>Source system</span>
            <input
              className="input"
              value={source}
              onChange={(e) => setSource(e.target.value)}
              placeholder="Identity provider"
            />
          </label>
          <fieldset className="field full" style={{ border: 0, padding: 0, margin: 0 }}>
            <legend>Supports controls</legend>
            <div className="checks">
              {allowedControls.map((c) => (
                <label key={c.id}>
                  <input
                    type="checkbox"
                    checked={controlIds.includes(c.id)}
                    onChange={(e) =>
                      setControlIds((ids) =>
                        e.target.checked ? [...ids, c.id] : ids.filter((x) => x !== c.id),
                      )
                    }
                  />
                  <span className="mono">{c.id}</span> {c.title}
                </label>
              ))}
            </div>
            <span className="hint">
              {session.role === 'owner'
                ? 'You can only attach evidence to controls you own.'
                : 'One artefact can support several controls.'}
            </span>
          </fieldset>
          <label className="field">
            <span>Collected on</span>
            <input
              className="input"
              type="date"
              required
              value={collectedAt}
              onChange={(e) => setCollectedAt(e.target.value)}
            />
          </label>
          <label className="field">
            <span>Refresh every</span>
            <select
              className="select"
              value={refreshDays}
              onChange={(e) => setRefreshDays(Number(e.target.value))}
            >
              {REFRESH_PRESETS.map((p) => (
                <option key={p.v} value={p.v}>
                  {p.l}
                </option>
              ))}
            </select>
            <span className="hint">
              Next refresh {formatDate(addDays(collectedAt || today, refreshDays))}
            </span>
          </label>
          <label className="field">
            <span>Hard expiry (optional)</span>
            <input
              className="input"
              type="date"
              value={expiresAt}
              onChange={(e) => setExpiresAt(e.target.value)}
            />
            <span className="hint">For certificates and contracts. Otherwise refresh date plus 30 days.</span>
          </label>
          <label className="field">
            <span>Attach file (optional)</span>
            <input
              className="input"
              type="file"
              accept={Object.keys(ALLOWED_TYPES).join(',')}
              onChange={(e) => setFile(e.target.files?.[0] ?? null)}
            />
            <span className="hint">
              PDF, PNG, JPEG, text, CSV or JSON. Up to {formatBytes(MAX_FILE_BYTES)}. Stored only in this
              browser.
            </span>
          </label>
          <label className="field full">
            <span>Notes</span>
            <textarea className="textarea" value={notes} onChange={(e) => setNotes(e.target.value)} />
          </label>
          <div className="form-actions full">
            <button type="button" className="btn" onClick={onClose}>
              Cancel
            </button>
            <button type="submit" className="btn primary" disabled={busy || controlIds.length === 0}>
              Add evidence
            </button>
          </div>
        </form>
      )}
    </Dialog>
  );
}

export function RefreshDialog({ evidence, onClose }: { evidence: Evidence | null; onClose: () => void }) {
  const { session, repo, run, today } = useData();
  const [date, setDate] = useState(today);
  const [note, setNote] = useState('');
  return (
    <Dialog
      open={!!evidence}
      onClose={onClose}
      title="Record a fresh collection"
      kicker={evidence?.id}
      variant="modal"
    >
      {evidence ? (
        <form
          onSubmit={async (e) => {
            e.preventDefault();
            if (
              await run(
                () => repo.refreshEvidence(session, evidence.id, date, note),
                `${evidence.id} refreshed.`,
              )
            )
              onClose();
          }}
          className="form-grid"
        >
          <p className="full prose">{evidence.title}</p>
          <label className="field">
            <span>Collected on</span>
            <input
              className="input"
              type="date"
              value={date}
              max={today}
              onChange={(e) => setDate(e.target.value)}
              required
            />
          </label>
          <div className="field">
            <span>Next refresh</span>
            <span className="mono" style={{ paddingTop: 6 }}>
              {formatDate(addDays(date || today, evidence.refreshDays))}
            </span>
          </div>
          <label className="field full">
            <span>Note (optional)</span>
            <input
              className="input"
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder="Re-exported after Q4 review"
            />
          </label>
          <div className="form-actions full">
            <button type="button" className="btn" onClick={onClose}>
              Cancel
            </button>
            <button type="submit" className="btn primary">
              Save refresh
            </button>
          </div>
        </form>
      ) : null}
    </Dialog>
  );
}

export function TestDialog({
  control,
  open,
  onClose,
}: {
  control: Control;
  open: boolean;
  onClose: () => void;
}) {
  const { data, session, repo, run, today } = useData();
  const last = data.tests
    .filter((t) => t.controlId === control.id)
    .sort((a, b) => b.testedAt.localeCompare(a.testedAt))[0];
  const [procedure, setProcedure] = useState(last?.procedure ?? '');
  const [sample, setSample] = useState(last?.sample ?? '');
  const [result, setResult] = useState<TestResult>('pass');
  const [exceptions, setExceptions] = useState('');
  const [testedAt, setTestedAt] = useState(today);
  const gate = can(session, { type: 'test.record', control });
  const rid = useId();
  return (
    <Dialog open={open} onClose={onClose} title="Record control test" kicker={control.id}>
      {!gate.allowed ? <p className="note alert">{gate.reason}</p> : null}
      <form
        className="form-grid"
        onSubmit={async (e) => {
          e.preventDefault();
          if (
            await run(
              () => repo.recordTest(session, control.id, { procedure, sample, result, exceptions, testedAt }),
              'Test recorded.',
            )
          )
            onClose();
        }}
      >
        <label className="field full">
          <span>Test procedure</span>
          <textarea
            className="textarea"
            required
            value={procedure}
            onChange={(e) => setProcedure(e.target.value)}
          />
        </label>
        <label className="field">
          <span>Sample</span>
          <input
            className="input"
            required
            value={sample}
            onChange={(e) => setSample(e.target.value)}
            placeholder="25 of 188 accounts"
          />
        </label>
        <label className="field">
          <span>Test date</span>
          <input
            className="input"
            type="date"
            required
            max={today}
            value={testedAt}
            onChange={(e) => setTestedAt(e.target.value)}
          />
        </label>
        <fieldset className="field full" style={{ border: 0, padding: 0, margin: 0 }} aria-describedby={rid}>
          <legend>Result</legend>
          <div style={{ display: 'flex', gap: 18, flexWrap: 'wrap', paddingTop: 4 }}>
            {(
              [
                ['pass', 'Pass'],
                ['exceptions', 'Pass with exceptions'],
                ['fail', 'Fail'],
              ] as const
            ).map(([v, l]) => (
              <label key={v} style={{ display: 'flex', gap: 6, alignItems: 'center' }}>
                <input
                  type="radio"
                  name="result"
                  value={v}
                  checked={result === v}
                  onChange={() => setResult(v)}
                />
                {l}
              </label>
            ))}
          </div>
          <span className="hint" id={rid}>
            Tester: {person(session.personId).name}. Testers cannot test controls they own.
          </span>
        </fieldset>
        {result !== 'pass' ? (
          <label className="field full">
            <span>Exceptions found</span>
            <textarea
              className="textarea"
              required
              value={exceptions}
              onChange={(e) => setExceptions(e.target.value)}
            />
          </label>
        ) : null}
        <div className="form-actions full">
          <button type="button" className="btn" onClick={onClose}>
            Cancel
          </button>
          <button type="submit" className="btn primary" disabled={!gate.allowed}>
            Record test
          </button>
        </div>
      </form>
    </Dialog>
  );
}

/** File list with download and attach, enforcing the permission rules through the repo. */
export function Attachments({ evidence }: { evidence: Evidence }) {
  const { data, session, repo, run } = useData();
  const files = data.files.filter((f) => f.evidenceId === evidence.id);
  const input = useRef<HTMLInputElement>(null);
  const controls = data.controls.filter((c) => evidence.controlIds.includes(c.id));
  const canEdit = can(session, { type: 'evidence.update', evidence, controls }).allowed;
  return (
    <div style={{ display: 'grid', gap: 4 }}>
      {files.map((f) => (
        <div key={f.id} style={{ display: 'flex', gap: 8, alignItems: 'baseline', flexWrap: 'wrap' }}>
          <button
            type="button"
            className="linkish"
            onClick={async () => {
              const full = await repo.getFile(f.id);
              if (full) downloadBlob(full.data, f.name);
            }}
          >
            {f.name}
          </button>
          <span className="faint mono" style={{ fontSize: 11.5 }}>
            {formatBytes(f.size)}
          </span>
          {canEdit ? (
            <button
              type="button"
              className="linkish faint"
              style={{ fontSize: 12 }}
              onClick={() => run(() => repo.removeFile(session, f.id), 'File removed.')}
            >
              Remove
            </button>
          ) : null}
        </div>
      ))}
      {canEdit ? (
        <>
          <input
            ref={input}
            type="file"
            hidden
            accept={Object.keys(ALLOWED_TYPES).join(',')}
            aria-label={`Attach a file to ${evidence.id}`}
            data-testid={`attach-${evidence.id}`}
            onChange={async (e) => {
              const f = e.target.files?.[0];
              e.target.value = '';
              if (f)
                await run(
                  () => repo.attachFile(session, evidence.id, f),
                  `${f.name} attached to ${evidence.id}.`,
                );
            }}
          />
          <button
            type="button"
            className="linkish faint nowrap"
            style={{ fontSize: 12, justifySelf: 'start' }}
            onClick={() => input.current?.click()}
          >
            Attach file
          </button>
        </>
      ) : files.length === 0 ? (
        <span className="faint">No files</span>
      ) : null}
    </div>
  );
}

export function CommentBox({ targetType, targetId }: { targetType: CommentTarget; targetId: string }) {
  const { session, repo, run } = useData();
  const [body, setBody] = useState('');
  const id = useId();
  return (
    <form
      onSubmit={async (e) => {
        e.preventDefault();
        if (await run(() => repo.addComment(session, targetType, targetId, body), 'Comment added.'))
          setBody('');
      }}
      style={{ display: 'grid', gap: 8, marginTop: 12 }}
    >
      <label htmlFor={id} className="field">
        <span>Add a comment</span>
      </label>
      <textarea
        id={id}
        className="textarea"
        value={body}
        onChange={(e) => setBody(e.target.value)}
        maxLength={2000}
      />
      <div>
        <button type="submit" className="btn" disabled={!body.trim()}>
          Post comment
        </button>
      </div>
    </form>
  );
}
