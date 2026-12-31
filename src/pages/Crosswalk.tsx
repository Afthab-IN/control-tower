import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { useData } from '../app/store';
import { CATALOG, FRAMEWORK_META } from '../domain/catalog';
import { leverage } from '../domain/readiness';
import { FRAMEWORK_IDS } from '../domain/types';
import { Cite, Empty, PageHead, Segmented, StatusMark } from '../ui/components';

export default function Crosswalk() {
  const { data, evals } = useData();
  const [q, setQ] = useState('');
  const [order, setOrder] = useState<'id' | 'reach'>('reach');
  const needle = q.trim().toLowerCase();

  const stats = useMemo(() => {
    const applicable = data.controls.filter((c) => c.applicable);
    const mappings = applicable.reduce((s, c) => s + leverage(c), 0);
    const coverage = FRAMEWORK_IDS.map((fw) => {
      const inScope = CATALOG[fw].filter((r) => !r.notApplicable);
      const covered = new Set(applicable.flatMap((c) => c.mappings[fw]));
      return { fw, covered: inScope.filter((r) => covered.has(r.id)).length, total: inScope.length };
    });
    return { applicable: applicable.length, mappings, coverage };
  }, [data.controls]);

  const rows = useMemo(() => {
    const list = data.controls.filter((c) => {
      if (!needle) return true;
      return (
        c.id.toLowerCase().includes(needle) ||
        c.title.toLowerCase().includes(needle) ||
        FRAMEWORK_IDS.some((fw) => c.mappings[fw].some((m) => m.toLowerCase().includes(needle)))
      );
    });
    return order === 'reach'
      ? [...list].sort((a, b) => leverage(b) - leverage(a) || a.id.localeCompare(b.id))
      : list;
  }, [data.controls, needle, order]);

  const maxReach = Math.max(...data.controls.map(leverage));

  return (
    <>
      <PageHead kicker="Unified control framework" title="Crosswalk">
        Instead of running four compliance programs, Cedarline runs one. Each row is a single control and
        every citation it satisfies. Test it once, collect the evidence once, and all four frameworks move
        together.
      </PageHead>

      <div className="scoreboard" style={{ marginBottom: 32 }}>
        <div className="score-cell">
          <span className="score-name">Requirement mappings</span>
          <span className="numeral">{stats.mappings}</span>
          <span className="score-sub">from {stats.applicable} applicable controls</span>
        </div>
        <div className="score-cell">
          <span className="score-name">Requirements per control</span>
          <span className="numeral">{(stats.mappings / stats.applicable).toFixed(1)}</span>
          <span className="score-sub">average reach of one control</span>
        </div>
        {stats.coverage.slice(0, 2).map((c) => (
          <div className="score-cell" key={c.fw}>
            <span className="score-name">{FRAMEWORK_META[c.fw].short} coverage</span>
            <span className="numeral">
              {c.covered}
              <sup>/{c.total}</sup>
            </span>
            <span className="score-sub">in-scope {FRAMEWORK_META[c.fw].unit} with a mapped control</span>
          </div>
        ))}
      </div>
      <p className="faint" style={{ fontSize: 12.5, marginTop: -16, marginBottom: 24 }}>
        Coverage:{' '}
        {stats.coverage.map((c) => `${FRAMEWORK_META[c.fw].short} ${c.covered}/${c.total}`).join(', ')}.
      </p>

      <div className="filters">
        <label className="field grow">
          <span>Find a citation or control</span>
          <input
            className="input"
            type="search"
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="Try CC6.1, A.8.24, 164.312 or PR.AA"
          />
        </label>
        <div className="field">
          <span>Order</span>
          <Segmented
            label="Order"
            value={order}
            onChange={setOrder}
            options={[
              { value: 'reach', label: 'Widest reach' },
              { value: 'id', label: 'Control id' },
            ]}
          />
        </div>
      </div>

      {rows.length === 0 ? (
        <Empty title={`No control maps to "${q}".`}>
          <span className="faint">
            If this is an in-scope requirement, it is a coverage gap. Check the readiness page for unmapped
            requirements.
          </span>
        </Empty>
      ) : (
        <div className="table-wrap">
          <table className="ledger xw responsive-records crosswalk-records" data-testid="xw-table">
            <thead>
              <tr>
                <th scope="col">Control</th>
                {FRAMEWORK_IDS.map((fw) => (
                  <th scope="col" key={fw}>
                    {FRAMEWORK_META[fw].short}
                  </th>
                ))}
                <th scope="col" className="num">
                  Reach
                </th>
              </tr>
            </thead>
            <tbody>
              {rows.map((c) => (
                <tr key={c.id}>
                  <td style={{ minWidth: 220 }}>
                    <Link className="row-link" to={`/controls/${c.id}`}>
                      {c.title}
                    </Link>
                    <div className="sub">
                      <StatusMark status={evals.get(c.id)!.status} label={false} />{' '}
                      <span className="mono">{c.id}</span>
                    </div>
                  </td>
                  {FRAMEWORK_IDS.map((fw) => (
                    <td key={fw} className="cites-cell" data-label={FRAMEWORK_META[fw].short}>
                      <div className="cites">
                        {c.mappings[fw].map((m) => (
                          <Cite
                            key={m}
                            framework={fw}
                            id={m}
                            hit={!!needle && m.toLowerCase().includes(needle)}
                          />
                        ))}
                        {c.mappings[fw].length === 0 ? <span className="faint">.</span> : null}
                      </div>
                    </td>
                  ))}
                  <td className="num nowrap" data-label="Reach">
                    <span
                      className="lever"
                      style={{ width: `${(leverage(c) / maxReach) * 48}px`, marginRight: 8 }}
                    />
                    <span className="mono">{leverage(c)}</span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </>
  );
}
