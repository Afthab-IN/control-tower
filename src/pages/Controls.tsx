import { useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { useData } from '../app/store';
import { DOMAINS } from '../data/controls';
import { PEOPLE } from '../data/people';
import { FRAMEWORK_META } from '../domain/catalog';
import { formatShort } from '../domain/dates';
import { STATUS_LABEL } from '../domain/status';
import { FRAMEWORK_IDS, type ControlStatus, type FrameworkId } from '../domain/types';
import { Empty, PageHead, Person, StatusMark } from '../ui/components';
import { EvidenceDialog } from '../ui/forms';
import { exportControlMatrix } from './exportMatrix';

type SortKey = 'id' | 'status' | 'next' | 'owner';
const STATUS_ORDER: Record<ControlStatus, number> = {
  not_implemented: 0,
  partial: 1,
  implemented: 2,
  not_applicable: 3,
};

export default function Controls() {
  const { data, evals, session, today, frameworks } = useData();
  const [params, setParams] = useSearchParams();
  const [q, setQ] = useState('');
  const [adding, setAdding] = useState(false);
  const status = (params.get('status') ?? '') as ControlStatus | '';
  const domain = params.get('domain') ?? '';
  const fw = (params.get('fw') ?? '') as FrameworkId | '';
  const owner = params.get('owner') ?? (params.get('mine') ? session.personId : '');
  const [sort, setSort] = useState<SortKey>('id');

  const set = (k: string, v: string) => {
    const next = new URLSearchParams(params);
    if (v) next.set(k, v);
    else next.delete(k);
    next.delete('mine');
    setParams(next, { replace: true });
  };

  const rows = useMemo(() => {
    const needle = q.trim().toLowerCase();
    const list = data.controls.filter((c) => {
      const ev = evals.get(c.id);
      if (status && ev?.status !== status) return false;
      if (domain && c.domain !== domain) return false;
      if (fw && c.mappings[fw].length === 0) return false;
      if (owner && c.ownerId !== owner) return false;
      if (needle) {
        const hay = [
          c.id,
          c.title,
          c.statement,
          ...c.mappings.hipaa,
          ...c.mappings.soc2,
          ...c.mappings.iso27001,
          ...c.mappings.csf,
        ]
          .join(' ')
          .toLowerCase();
        if (!hay.includes(needle)) return false;
      }
      return true;
    });
    const by: Record<SortKey, (a: (typeof list)[number], b: (typeof list)[number]) => number> = {
      id: (a, b) => a.id.localeCompare(b.id),
      status: (a, b) =>
        STATUS_ORDER[evals.get(a.id)!.status] - STATUS_ORDER[evals.get(b.id)!.status] ||
        a.id.localeCompare(b.id),
      next: (a, b) => {
        const da = evals.get(a.id)?.nextTestDue ?? '9999';
        const db = evals.get(b.id)?.nextTestDue ?? '9999';
        return da.localeCompare(db);
      },
      owner: (a, b) => a.ownerId.localeCompare(b.ownerId) || a.id.localeCompare(b.id),
    };
    return [...list].sort(by[sort]);
  }, [data.controls, evals, q, status, domain, fw, owner, sort]);

  const owners = PEOPLE.filter((p) => data.controls.some((c) => c.ownerId === p.id));
  const sortBtn = (k: SortKey, label: string) => (
    <button type="button" className="sort" onClick={() => setSort(k)} aria-label={`Sort by ${label}`}>
      {label}
      {sort === k ? ' ↓' : ''}
    </button>
  );

  return (
    <>
      <PageHead
        kicker={`${data.controls.length} controls · ${Object.keys(DOMAINS).length} domains`}
        title="Control library"
        actions={
          <>
            <button type="button" className="btn" onClick={() => exportControlMatrix(data, evals, today)}>
              Export CSV
            </button>
            {session.role !== 'auditor' ? (
              <button type="button" className="btn primary" onClick={() => setAdding(true)}>
                Add evidence
              </button>
            ) : null}
          </>
        }
      >
        Each Cedarline control is written once and mapped to every requirement it satisfies. Status is
        computed from evidence freshness and the latest operating effectiveness test.
      </PageHead>

      <div className="filters" role="search">
        <label className="field grow">
          <span>Search</span>
          <input
            className="input"
            type="search"
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="Title, id or citation, e.g. A.8.24 or 164.312(b)"
          />
        </label>
        <label className="field">
          <span>Status</span>
          <select className="select" value={status} onChange={(e) => set('status', e.target.value)}>
            <option value="">All</option>
            {(Object.keys(STATUS_LABEL) as ControlStatus[]).map((s) => (
              <option key={s} value={s}>
                {STATUS_LABEL[s]}
              </option>
            ))}
          </select>
        </label>
        <label className="field">
          <span>Domain</span>
          <select className="select" value={domain} onChange={(e) => set('domain', e.target.value)}>
            <option value="">All</option>
            {Object.entries(DOMAINS).map(([k, v]) => (
              <option key={k} value={k}>
                {v}
              </option>
            ))}
          </select>
        </label>
        <label className="field">
          <span>Framework</span>
          <select className="select" value={fw} onChange={(e) => set('fw', e.target.value)}>
            <option value="">All</option>
            {FRAMEWORK_IDS.map((f) => (
              <option key={f} value={f}>
                {FRAMEWORK_META[f].short}
              </option>
            ))}
          </select>
        </label>
        <label className="field">
          <span>Owner</span>
          <select className="select" value={owner} onChange={(e) => set('owner', e.target.value)}>
            <option value="">Anyone</option>
            {owners.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name}
              </option>
            ))}
          </select>
        </label>
      </div>

      <p className="faint" style={{ fontSize: 12.5, marginBottom: 8 }} aria-live="polite">
        Showing {rows.length} of {data.controls.length}.{' '}
        {fw ? `${FRAMEWORK_META[fw].short} readiness ${frameworks[fw].score}%.` : ''}
      </p>

      {rows.length === 0 ? (
        <Empty title="No controls match these filters.">
          <button
            type="button"
            className="btn small"
            onClick={() => {
              setQ('');
              setParams({}, { replace: true });
            }}
          >
            Clear filters
          </button>
        </Empty>
      ) : (
        <div className="table-wrap">
          <label className="mobile-record-sort">
            Sort by{' '}
            <select
              aria-label="Sort controls"
              className="select"
              value={sort}
              onChange={(e) => setSort(e.target.value as SortKey)}
            >
              <option value="id">Control</option>
              <option value="owner">Owner</option>
              <option value="status">Status</option>
              <option value="next">Next test</option>
            </select>
          </label>
          <table className="ledger responsive-records" data-testid="controls-table">
            <thead>
              <tr>
                <th scope="col">{sortBtn('id', 'Control')}</th>
                <th scope="col" className="hide-sm">
                  {sortBtn('owner', 'Owner')}
                </th>
                <th scope="col">{sortBtn('status', 'Status')}</th>
                <th scope="col" className="hide-sm">
                  Evidence
                </th>
                <th scope="col" className="hide-sm">
                  {sortBtn('next', 'Next test')}
                </th>
                <th scope="col" className="num hide-sm" title="Requirements mapped per framework">
                  H · S · I · N
                </th>
              </tr>
            </thead>
            <tbody>
              {rows.map((c) => {
                const ev = evals.get(c.id)!;
                const e = ev.evidence;
                const total = e.fresh + e.due + e.stale + e.expired;
                return (
                  <tr key={c.id}>
                    <td>
                      <Link className="row-link" to={`/controls/${c.id}`}>
                        {c.title}
                      </Link>
                      <div className="sub">
                        <span className="mono">{c.id}</span> · {DOMAINS[c.domain]}
                      </div>
                    </td>
                    <td className="hide-sm" data-label="Owner">
                      <Person id={c.ownerId} />
                    </td>
                    <td data-label="Status">
                      <StatusMark status={ev.status} />
                    </td>
                    <td className="hide-sm mono" data-label="Evidence" style={{ fontSize: 12 }}>
                      {c.applicable ? (
                        total === 0 ? (
                          <span className="accent">none</span>
                        ) : (
                          <>
                            {e.fresh + e.due}/{total} valid
                            {e.stale + e.expired ? (
                              <span className="accent"> · {e.stale + e.expired} lapsed</span>
                            ) : null}
                          </>
                        )
                      ) : (
                        <span className="faint">n/a</span>
                      )}
                    </td>
                    <td className="hide-sm mono nowrap" data-label="Next test" style={{ fontSize: 12 }}>
                      {ev.nextTestDue ? (
                        <span className={ev.testCurrent ? '' : 'accent'}>{formatShort(ev.nextTestDue)}</span>
                      ) : c.applicable ? (
                        <span className="accent">never tested</span>
                      ) : (
                        <span className="faint">n/a</span>
                      )}
                    </td>
                    <td className="num mono hide-sm nowrap" data-label="Mappings" style={{ fontSize: 12 }}>
                      {c.mappings.hipaa.length} · {c.mappings.soc2.length} · {c.mappings.iso27001.length} ·{' '}
                      {c.mappings.csf.length}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
      <EvidenceDialog open={adding} onClose={() => setAdding(false)} />
    </>
  );
}
