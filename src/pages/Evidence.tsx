import { useEffect, useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { useData } from '../app/store';
import { PEOPLE } from '../data/people';
import { formatBytes, MAX_TOTAL_BYTES } from '../domain/files';
import { can } from '../domain/permissions';
import { expiryDate, freshness, refreshDate, type Freshness } from '../domain/status';
import type { Evidence, EvidenceType } from '../domain/types';
import { Dialog, Empty, FreshTag, PageHead, Person } from '../ui/components';
import { Attachments, EVIDENCE_TYPES, EvidenceDialog, RefreshDialog, TYPE_LABEL } from '../ui/forms';

const ORDER: Freshness[] = ['expired', 'stale', 'due', 'fresh'];
const LABEL: Record<Freshness, string> = {
  fresh: 'Fresh',
  due: 'Due soon',
  stale: 'Stale',
  expired: 'Expired',
};

export default function EvidencePage() {
  const { data, session, repo, run, today } = useData();
  const [params, setParams] = useSearchParams();
  const focus = params.get('focus');
  const [q, setQ] = useState('');
  const [type, setType] = useState<EvidenceType | ''>('');
  const fresh = (params.get('freshness') ?? '') as Freshness | '';
  const [owner, setOwner] = useState('');
  const [adding, setAdding] = useState(false);
  const [refreshing, setRefreshing] = useState<Evidence | null>(null);
  const [deleting, setDeleting] = useState<Evidence | null>(null);

  const withF = useMemo(
    () => data.evidence.map((e) => ({ e, f: freshness(e, today) })),
    [data.evidence, today],
  );
  const counts = ORDER.reduce<Record<Freshness, number>>(
    (acc, k) => ({ ...acc, [k]: withF.filter((x) => x.f === k).length }),
    { fresh: 0, due: 0, stale: 0, expired: 0 },
  );
  const used = data.files.reduce((s, f) => s + f.size, 0);

  const rows = withF
    .filter(({ e, f }) => {
      if (type && e.type !== type) return false;
      if (fresh && f !== fresh) return false;
      if (owner && e.ownerId !== owner) return false;
      const n = q.trim().toLowerCase();
      if (n && ![e.id, e.title, e.source, ...e.controlIds].join(' ').toLowerCase().includes(n)) return false;
      return true;
    })
    .sort(
      (a, b) => ORDER.indexOf(a.f) - ORDER.indexOf(b.f) || refreshDate(a.e).localeCompare(refreshDate(b.e)),
    );

  useEffect(() => {
    if (focus) document.getElementById(`ev-${focus}`)?.scrollIntoView({ block: 'center' });
  }, [focus]);

  const setFresh = (v: string) => {
    const next = new URLSearchParams(params);
    if (v) next.set('freshness', v);
    else next.delete('freshness');
    setParams(next, { replace: true });
  };

  return (
    <>
      <PageHead
        kicker={`${data.evidence.length} items · ${formatBytes(used)} of ${formatBytes(MAX_TOTAL_BYTES)} attachments`}
        title="Evidence locker"
        actions={
          session.role !== 'auditor' ? (
            <button type="button" className="btn primary" onClick={() => setAdding(true)}>
              Add evidence
            </button>
          ) : null
        }
      >
        Every artefact has a refresh frequency. When it passes its refresh date it turns stale and the
        controls it supports drop to Partial; once expired, it no longer counts at all.
      </PageHead>

      <div className="scoreboard" style={{ marginBottom: 28 }}>
        {ORDER.map((k) => (
          <button
            key={k}
            type="button"
            className="score-cell score-btn"
            onClick={() => setFresh(fresh === k ? '' : k)}
            aria-pressed={fresh === k}
          >
            <span className="score-name">
              {LABEL[k]}
              {fresh === k ? ' (filtered)' : ''}
            </span>
            <span className={`numeral${(k === 'expired' || k === 'stale') && counts[k] ? ' alert' : ''}`}>
              {counts[k]}
            </span>
          </button>
        ))}
      </div>

      <div className="filters" role="search">
        <label className="field grow">
          <span>Search</span>
          <input
            className="input"
            type="search"
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="Title, id, source or control"
          />
        </label>
        <label className="field">
          <span>Type</span>
          <select
            className="select"
            value={type}
            onChange={(e) => setType(e.target.value as EvidenceType | '')}
          >
            <option value="">All types</option>
            {EVIDENCE_TYPES.map((t) => (
              <option key={t.v} value={t.v}>
                {t.l}
              </option>
            ))}
          </select>
        </label>
        <label className="field">
          <span>Freshness</span>
          <select className="select" value={fresh} onChange={(e) => setFresh(e.target.value)}>
            <option value="">Any</option>
            {ORDER.map((k) => (
              <option key={k} value={k}>
                {LABEL[k]}
              </option>
            ))}
          </select>
        </label>
        <label className="field">
          <span>Owner</span>
          <select className="select" value={owner} onChange={(e) => setOwner(e.target.value)}>
            <option value="">Anyone</option>
            {PEOPLE.filter((p) => data.evidence.some((e) => e.ownerId === p.id)).map((p) => (
              <option key={p.id} value={p.id}>
                {p.name}
              </option>
            ))}
          </select>
        </label>
      </div>

      {rows.length === 0 ? (
        <Empty title="No evidence matches these filters." />
      ) : (
        <div className="table-wrap">
          <table className="ledger responsive-records" data-testid="evidence-table">
            <thead>
              <tr>
                <th scope="col">Evidence</th>
                <th scope="col">Freshness</th>
                <th scope="col" className="hide-sm">
                  Collected
                </th>
                <th scope="col" className="hide-sm">
                  Refresh by
                </th>
                <th scope="col" className="hide-sm">
                  Owner
                </th>
                <th scope="col">Files</th>
                <th scope="col">
                  <span className="sr-only">Actions</span>
                </th>
              </tr>
            </thead>
            <tbody>
              {rows.map(({ e, f }) => {
                const controls = data.controls.filter((c) => e.controlIds.includes(c.id));
                const canUpdate = can(session, { type: 'evidence.update', evidence: e, controls }).allowed;
                const canDelete = can(session, { type: 'evidence.delete', evidence: e }).allowed;
                return (
                  <tr key={e.id} id={`ev-${e.id}`} className={focus === e.id ? 'is-selected flash' : ''}>
                    <td>
                      <strong style={{ fontWeight: 500 }}>{e.title}</strong>
                      <div className="sub">
                        <span className="mono">{e.id}</span> · {TYPE_LABEL[e.type]} · {e.source} · supports{' '}
                        {e.controlIds.map((cid, i) => (
                          <span key={cid}>
                            {i ? ', ' : ''}
                            <Link to={`/controls/${cid}`} className="mono">
                              {cid}
                            </Link>
                          </span>
                        ))}
                      </div>
                      {e.notes ? <div className="sub">{e.notes}</div> : null}
                    </td>
                    <td data-label="Freshness">
                      <FreshTag f={f} />
                    </td>
                    <td className="mono nowrap hide-sm" data-label="Collected">
                      {e.collectedAt}
                    </td>
                    <td className="mono nowrap hide-sm" data-label="Refresh by">
                      {refreshDate(e)}
                      <div className="sub">
                        every {e.refreshDays}d · expires {expiryDate(e)}
                      </div>
                    </td>
                    <td className="hide-sm" data-label="Owner">
                      <Person id={e.ownerId} />
                    </td>
                    <td data-label="Files">
                      <Attachments evidence={e} />
                    </td>
                    <td className="num nowrap record-actions">
                      {canUpdate ? (
                        <button type="button" className="btn small" onClick={() => setRefreshing(e)}>
                          Refresh
                        </button>
                      ) : null}{' '}
                      {canDelete ? (
                        <button type="button" className="btn small danger" onClick={() => setDeleting(e)}>
                          Delete
                        </button>
                      ) : null}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      <EvidenceDialog open={adding} onClose={() => setAdding(false)} />
      <RefreshDialog evidence={refreshing} onClose={() => setRefreshing(null)} />
      <Dialog
        open={!!deleting}
        onClose={() => setDeleting(null)}
        title="Delete evidence?"
        kicker={deleting?.id}
        variant="modal"
      >
        {deleting ? (
          <>
            <p>
              <strong>{deleting.title}</strong> and its attached files will be removed. Controls{' '}
              {deleting.controlIds.join(', ')} will be re-scored. The deletion is recorded in the activity
              log.
            </p>
            <div className="form-actions">
              <button type="button" className="btn" onClick={() => setDeleting(null)}>
                Cancel
              </button>
              <button
                type="button"
                className="btn danger"
                onClick={async () => {
                  if (await run(() => repo.deleteEvidence(session, deleting.id), `${deleting.id} deleted.`))
                    setDeleting(null);
                }}
              >
                Delete evidence
              </button>
            </div>
          </>
        ) : null}
      </Dialog>
    </>
  );
}
