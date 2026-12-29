import { useEffect, useState } from 'react';
import { useLog } from '../app/hooks';
import { useData } from '../app/store';
import { GENESIS_HASH, type VerifyResult } from '../domain/hashchain';
import { can, ROLE_LABEL } from '../domain/permissions';
import type { Role } from '../domain/types';
import { downloadBlob, Empty, PageHead } from '../ui/components';
import { describeAction } from './logText';

export default function Log() {
  const { session, repo, run, revision, today } = useData();
  const entries = useLog();
  const [result, setResult] = useState<VerifyResult | null>(null);
  const [checking, setChecking] = useState(false);
  const [target, setTarget] = useState('');
  const [q, setQ] = useState('');
  const canTamper = can(session, { type: 'log.tamper' }).allowed;

  // Any new write invalidates a previous verification result.
  useEffect(() => setResult(null), [revision]);

  async function verify() {
    setChecking(true);
    const r = await repo.verifyLog();
    setResult(r);
    setChecking(false);
    if (!r.ok) document.getElementById(`log-${r.seq}`)?.scrollIntoView({ block: 'center' });
  }

  const bad = result && !result.ok ? result.seq : null;
  const n = q.trim().toLowerCase();
  const rows = (entries ?? []).filter(
    (e) =>
      !n || [e.actorName, e.action, e.target, e.detail, String(e.seq)].join(' ').toLowerCase().includes(n),
  );

  return (
    <>
      <PageHead
        kicker={`${entries?.length ?? 0} entries · append-only`}
        title="Activity log"
        actions={
          <>
            <button
              type="button"
              className="btn"
              disabled={!entries}
              onClick={() =>
                entries &&
                downloadBlob(
                  new Blob([JSON.stringify([...entries].reverse(), null, 2)], { type: 'application/json' }),
                  `cedarline-activity-log-${today}.json`,
                )
              }
            >
              Export JSON
            </button>
            <button type="button" className="btn primary" onClick={verify} disabled={checking}>
              {checking ? 'Verifying' : 'Verify integrity'}
            </button>
          </>
        }
      >
        Each entry stores the SHA-256 hash of the entry before it, and its own hash covers every field.
        Editing, deleting or reordering any entry breaks the chain from that point on. Verification recomputes
        every hash in your browser with Web Crypto.
      </PageHead>

      <div
        className={`verify-panel${result && !result.ok ? ' bad' : ''}`}
        aria-live="polite"
        data-testid="verify-panel"
      >
        {result === null ? (
          <>
            <span className="verify-big faint">Not yet verified</span>
            <span className="muted">Run a verification to recompute all {entries?.length ?? 0} hashes.</span>
          </>
        ) : result.ok ? (
          <>
            <span className="verify-big">Chain intact</span>
            <span className="muted">
              {result.count} entries verified. Head hash{' '}
              <span className="hash">{result.head.slice(0, 24)}</span>
            </span>
          </>
        ) : (
          <>
            <span className="verify-big accent">Tampering at #{result.seq}</span>
            <span>
              {result.message} Entries after #{result.seq} can no longer be trusted until the original is
              restored.
            </span>
          </>
        )}
      </div>

      <div className="filters">
        <label className="field grow">
          <span>Filter</span>
          <input
            className="input"
            type="search"
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="Person, action, record id"
          />
        </label>
      </div>

      {entries === null ? (
        <p className="faint">Loading log.</p>
      ) : rows.length === 0 ? (
        <Empty title="No entries match." />
      ) : (
        <div className="table-wrap">
          <table className="ledger" data-testid="log-table">
            <thead>
              <tr>
                <th scope="col" className="num">
                  #
                </th>
                <th scope="col">When</th>
                <th scope="col">Event</th>
                <th scope="col" className="hide-sm">
                  Hash / previous
                </th>
              </tr>
            </thead>
            <tbody>
              {rows.map((e) => (
                <tr key={e.seq} id={`log-${e.seq}`} className={bad === e.seq ? 'tampered' : ''}>
                  <td className="num mono">{e.seq}</td>
                  <td className="mono nowrap" style={{ fontSize: 12 }}>
                    {e.ts.slice(0, 10)}
                    <div className="sub">{e.ts.slice(11, 16)} UTC</div>
                  </td>
                  <td>
                    <strong style={{ fontWeight: 500 }}>{e.actorName}</strong>
                    {e.role !== 'system' ? (
                      <span className={`role-tag ${e.role}`}>{ROLE_LABEL[e.role as Role]}</span>
                    ) : null}{' '}
                    {describeAction(e.action)} <span className="mono">{e.target}</span>
                    <div className="sub">{e.detail}</div>
                  </td>
                  <td className="hide-sm" style={{ maxWidth: 260 }}>
                    <div className="hash">{e.hash.slice(0, 16)}</div>
                    <div className="hash">
                      {e.prevHash === GENESIS_HASH ? 'genesis' : e.prevHash.slice(0, 16)}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      <details className="demo no-print">
        <summary>Demonstrate tamper detection</summary>
        <div style={{ display: 'grid', gap: 12, paddingTop: 12 }}>
          <p className="prose">
            This simulates someone with direct database access rewriting history. It edits a stored entry in
            IndexedDB, bypassing the append-only write path. Then run "Verify integrity". "Reset demo data" in
            the side menu restores the original chain.
          </p>
          {canTamper ? (
            <div style={{ display: 'flex', gap: 8, alignItems: 'end', flexWrap: 'wrap' }}>
              <label className="field">
                <span>Entry #</span>
                <select className="select" value={target} onChange={(e) => setTarget(e.target.value)}>
                  <option value="">Choose</option>
                  {(entries ?? []).map((e) => (
                    <option key={e.seq} value={e.seq}>
                      #{e.seq} {e.action}
                    </option>
                  ))}
                </select>
              </label>
              <button
                type="button"
                className="btn danger"
                disabled={!target}
                onClick={() =>
                  run(
                    () => repo.tamperLog(session, Number(target), 'edit'),
                    `Entry #${target} altered. Now verify.`,
                  )
                }
              >
                Alter entry text
              </button>
              <button
                type="button"
                className="btn danger"
                disabled={!target}
                onClick={() =>
                  run(
                    () => repo.tamperLog(session, Number(target), 'rehash'),
                    `Entry #${target} altered and re-hashed. Now verify.`,
                  )
                }
              >
                Alter and recompute its hash
              </button>
            </div>
          ) : (
            <p className="note">Switch to the Compliance Admin role to run this demonstration.</p>
          )}
        </div>
      </details>
    </>
  );
}
