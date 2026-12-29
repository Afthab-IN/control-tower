import { Link } from 'react-router-dom';
import { useLocalFlag, useLog } from '../app/hooks';
import { useData } from '../app/store';
import { FRAMEWORK_META } from '../domain/catalog';
import { formatShort, relativeDays } from '../domain/dates';
import { EFFORT_LABEL } from '../domain/gaps';
import { statusCounts } from '../domain/status';
import { buildEvents, EVENT_LABEL, overdue, upcoming } from '../domain/timeline';
import { FRAMEWORK_IDS } from '../domain/types';
import { DistBar, PageHead, Person, Section, StatusMark } from '../ui/components';
import { describeAction } from './logText';

export function Overview() {
  const { data, evals, frameworks, gaps, today, asOfOffset } = useData();
  const [hideStart, setHideStart] = useLocalFlag('ct.start.hidden');
  const log = useLog(6);
  const counts = statusCounts(evals.values());
  const applicable = data.controls.length - counts.not_applicable;
  const events = buildEvents({ ...data, evals });
  const next = upcoming(events, today, 14);
  const late = overdue(events, today);
  const openReqs = data.requests.filter((r) => r.status !== 'accepted');
  const byId = new Map(data.controls.map((c) => [c.id, c]));

  return (
    <>
      <PageHead
        kicker={`Cedarline Health · ${asOfOffset ? `projected to ${today}` : today}`}
        title="Compliance overview"
        actions={
          <>
            {hideStart ? (
              <button type="button" className="btn" onClick={() => setHideStart(false)}>
                Start here
              </button>
            ) : null}
            <Link className="btn primary" to="/report">
              Auditor report
            </Link>
          </>
        }
      >
        Readiness for the SOC 2 Type II audit, the HIPAA Security Rule and the ISO 27001 gap assessment,
        computed live from evidence freshness and control test results.
      </PageHead>

      {!hideStart ? (
        <section className="start" aria-labelledby="start-title">
          <div>
            <div className="label">Start here</div>
            <h2 id="start-title" style={{ marginTop: 8 }}>
              One control library proves four frameworks at once.
            </h2>
            <p className="prose" style={{ marginTop: 10 }}>
              Cedarline Health is a fictional outpatient group with 9 clinics and 162 staff. Its compliance
              lead runs the whole program from here. Nothing is typed in by hand: every score below is
              calculated from the evidence and tests behind it.
            </p>
            <div style={{ display: 'flex', gap: 8, marginTop: 16, flexWrap: 'wrap' }}>
              <Link className="btn primary" to="/controls/CL-AC-03">
                Open a control
              </Link>
              <button type="button" className="btn ghost" onClick={() => setHideStart(true)}>
                Hide this panel
              </button>
            </div>
          </div>
          <ol>
            <li>
              <span>
                <strong>Controls</strong> are written once and mapped to HIPAA, SOC 2, ISO 27001 and NIST CSF
                citations. Status (Implemented, Partial, Not implemented) is computed from evidence age and
                test results.
              </span>
            </li>
            <li>
              <span>
                <strong>Evidence goes stale on its own.</strong> Use "View as of" at the top to jump 30 to 90
                days ahead and watch scores fall as refresh dates pass.
              </span>
            </li>
            <li>
              <span>
                <strong>Switch role</strong> (top right) to External Auditor: read-only, but able to raise
                requests. Open the auditor in a second tab and changes sync live between them.
              </span>
            </li>
            <li>
              <span>
                <strong>Every change is hash-chained</strong> in the activity log. "Verify integrity" proves
                no entry was edited after the fact.
              </span>
            </li>
          </ol>
        </section>
      ) : null}

      <div className="scoreboard" aria-label="Framework readiness">
        {FRAMEWORK_IDS.map((fw) => {
          const r = frameworks[fw];
          const met = r.counts.met + r.counts.documented;
          return (
            <Link key={fw} to={`/frameworks/${fw}`} className="score-cell" data-testid={`score-${fw}`}>
              <span className="score-name">{FRAMEWORK_META[fw].name}</span>
              <span className={`numeral${(r.score ?? 0) < 60 ? ' alert' : ''}`}>
                {r.score ?? 0}
                <sup>%</sup>
              </span>
              <DistBar
                label={`${FRAMEWORK_META[fw].short} requirements`}
                parts={[
                  { key: 'met', value: met, label: 'met' },
                  { key: 'partial', value: r.counts.partial, label: 'partial' },
                  { key: 'unmet', value: r.counts.unmet, label: 'not met' },
                  { key: 'uncovered', value: r.counts.uncovered, label: 'no control' },
                ]}
              />
              <span className="score-sub">
                {met} of {r.inScope} {FRAMEWORK_META[fw].unit} fully met
                {r.counts.uncovered ? `, ${r.counts.uncovered} unmapped` : ''}
              </span>
            </Link>
          );
        })}
      </div>

      <div className="grid-12">
        <div className="span-7">
          <Section title="Fix next" meta={<Link to="/frameworks#gaps">All {gaps.length} gaps</Link>}>
            <div className="table-wrap">
              <table className="ledger">
                <thead>
                  <tr>
                    <th scope="col">Control</th>
                    <th scope="col">Status</th>
                    <th scope="col">Action</th>
                    <th scope="col" className="num">
                      Effort
                    </th>
                    <th scope="col" className="num">
                      Priority
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {gaps.slice(0, 8).map((g) => {
                    const c = byId.get(g.controlId)!;
                    return (
                      <tr key={g.controlId}>
                        <td>
                          <Link className="row-link" to={`/controls/${c.id}`}>
                            {c.title}
                          </Link>
                          <div className="sub mono">{c.id}</div>
                        </td>
                        <td>
                          <StatusMark status={g.status} />
                        </td>
                        <td>{g.action}</td>
                        <td className="num">{EFFORT_LABEL[g.effort]}</td>
                        <td className="num mono">{g.priority.toFixed(1)}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </Section>

          <Section title="Recent activity" meta={<Link to="/log">Full log</Link>}>
            {log === null ? (
              <p className="faint">Loading activity.</p>
            ) : (
              <table className="ledger compact">
                <tbody>
                  {log.map((e) => (
                    <tr key={e.seq}>
                      <td className="id faint" style={{ width: 52 }}>
                        #{e.seq}
                      </td>
                      <td>
                        <strong style={{ fontWeight: 500 }}>{e.actorName}</strong> {describeAction(e.action)}{' '}
                        <span className="mono">{e.target}</span>
                        <div className="sub">{e.detail}</div>
                      </td>
                      <td className="num faint nowrap">{formatShort(e.ts.slice(0, 10))}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </Section>
        </div>

        <div className="span-5">
          <Section title="Control status" meta={`${applicable} in scope`}>
            <DistBar
              label="Control status"
              parts={[
                { key: 'implemented', value: counts.implemented, label: 'implemented' },
                { key: 'partial', value: counts.partial, label: 'partial' },
                { key: 'not_implemented', value: counts.not_implemented, label: 'not implemented' },
              ]}
            />
            <dl className="kv" style={{ marginTop: 14 }}>
              {(['implemented', 'partial', 'not_implemented', 'not_applicable'] as const).map((s) => (
                <div key={s} style={{ display: 'contents' }}>
                  <dt>
                    <StatusMark status={s} />
                  </dt>
                  <dd className="num" style={{ textAlign: 'right' }}>
                    <Link to={`/controls?status=${s}`} className="mono">
                      {counts[s]}
                    </Link>
                  </dd>
                </div>
              ))}
            </dl>
          </Section>

          <Section title="Next 14 days" meta={<Link to="/calendar">Calendar</Link>}>
            {late.length ? (
              <p className="alert-line" style={{ marginBottom: 8 }}>
                <Link to="/calendar#overdue">{late.length} items overdue</Link>
              </p>
            ) : null}
            {next.length === 0 ? (
              <p className="faint">Nothing due in the next two weeks.</p>
            ) : (
              <table className="ledger compact">
                <tbody>
                  {next.slice(0, 7).map((e) => (
                    <tr key={`${e.kind}-${e.ref}`}>
                      <td className="nowrap mono" style={{ width: 70 }}>
                        {formatShort(e.date)}
                      </td>
                      <td>
                        <Link to={e.href} className="row-link">
                          {e.title}
                        </Link>
                        <div className="sub">
                          {EVENT_LABEL[e.kind]} · <Person id={e.ownerId} /> · {relativeDays(today, e.date)}
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </Section>

          <Section title="Open audit requests" meta={<Link to="/audit">Audit room</Link>}>
            <table className="ledger compact">
              <tbody>
                {openReqs.slice(0, 6).map((r) => (
                  <tr key={r.id}>
                    <td className="id" style={{ width: 70 }}>
                      {r.id}
                    </td>
                    <td>
                      <Link to={`/audit/${r.id}`} className="row-link">
                        {r.title}
                      </Link>
                      <div className={`sub${r.dueAt < today ? ' alert-line' : ''}`}>
                        {r.status === 'open'
                          ? 'Open'
                          : r.status === 'returned'
                            ? 'Returned'
                            : 'Awaiting auditor'}{' '}
                        · due {formatShort(r.dueAt)}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </Section>
        </div>
      </div>
    </>
  );
}
