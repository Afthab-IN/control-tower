import { useEffect, useState } from 'react';
import { useData } from '../app/store';
import { person } from '../data/people';
import { CATALOG, FRAMEWORK_META, findRequirement } from '../domain/catalog';
import { formatDate } from '../domain/dates';
import type { VerifyResult } from '../domain/hashchain';
import { executiveSummary } from '../domain/report';
import { currentResidual, RISK_APPETITE, score } from '../domain/risk';
import { expiryDate, freshness, STATUS_LABEL } from '../domain/status';
import { FRAMEWORK_IDS } from '../domain/types';
import { PageHead, StatusMark } from '../ui/components';
import { REQ_STATUS } from './Audit';
import { exportControlMatrix } from './exportMatrix';

export default function Report() {
  const { data, evals, frameworks, today, repo, revision } = useData();
  const [integrity, setIntegrity] = useState<VerifyResult | null>(null);
  useEffect(() => {
    let live = true;
    void repo.verifyLog().then((r) => live && setIntegrity(r));
    return () => {
      live = false;
    };
  }, [repo, revision]);

  const summary = executiveSummary(frameworks, evals, data.requests, today);
  const failedTests = data.controls
    .map((c) => ({ c, ev: evals.get(c.id)! }))
    .filter(({ ev }) => ev.latestTest && ev.latestTest.result !== 'pass');
  const lapsed = data.evidence
    .map((e) => ({ e, f: freshness(e, today) }))
    .filter((x) => x.f === 'stale' || x.f === 'expired');
  const uncovered = FRAMEWORK_IDS.flatMap((fw) =>
    frameworks[fw].requirements.filter((r) => r.state === 'uncovered').map((r) => ({ fw, r })),
  );
  const riskRows = data.risks
    .map((r) => ({ r, cur: score(currentResidual(r, evals)) }))
    .filter((x) => x.cur > RISK_APPETITE || x.r.treatment === 'accept');
  const open = data.requests.filter((r) => r.status !== 'accepted');
  const na = data.controls.filter((c) => !c.applicable);
  const soa = CATALOG.iso27001.filter((r) => r.notApplicable);

  return (
    <article>
      <div className="no-print">
        <PageHead
          kicker="Auditor-ready report"
          title="Readiness report"
          actions={
            <>
              <button type="button" className="btn" onClick={() => exportControlMatrix(data, evals, today)}>
                Control matrix CSV
              </button>
              <button type="button" className="btn primary" onClick={() => window.print()}>
                Print or save as PDF
              </button>
            </>
          }
        >
          Formatted for print. Use your browser's print dialog and choose "Save as PDF". Every figure is
          computed at the moment of printing from the live records.
        </PageHead>
      </div>

      <section className="report-cover" aria-label="Cover">
        <div className="label">Cedarline Health · Confidential</div>
        <h2
          className="report-title"
          style={{
            fontSize: 40,
            fontWeight: 400,
            letterSpacing: '-0.025em',
            lineHeight: 1.1,
            marginTop: 14,
            maxWidth: '18ch',
          }}
        >
          Information security compliance readiness
        </h2>
        <p className="muted" style={{ marginTop: 14, maxWidth: '60ch' }}>
          SOC 2 Type II, HIPAA Security Rule, ISO/IEC 27001:2022 Annex A and NIST CSF 2.0. Prepared for
          Halvorsen &amp; Pike LLP.
        </p>
        <dl className="kv" style={{ marginTop: 28, maxWidth: 560 }}>
          <dt>Status as of</dt>
          <dd>{formatDate(today)}</dd>
          <dt>Prepared by</dt>
          <dd>
            {person('p-renata').name}, {person('p-renata').title}
          </dd>
          <dt>Scope</dt>
          <dd>9 clinics, remote revenue-cycle team, 162 workforce members</dd>
          <dt>Activity log</dt>
          <dd data-testid="report-integrity">
            {integrity === null
              ? 'Verifying'
              : integrity.ok
                ? `${integrity.count} entries, hash chain verified (head ${integrity.head.slice(0, 16)})`
                : `Integrity check FAILED at entry #${integrity.seq}`}
          </dd>
        </dl>
      </section>

      <section className="section report-section">
        <div className="section-head">
          <h2>1. Executive summary</h2>
        </div>
        <p style={{ fontSize: 17, maxWidth: '70ch' }}>{summary.headline}</p>
        <ul style={{ maxWidth: '75ch', paddingLeft: 18, marginTop: 12, color: 'var(--ink-2)' }}>
          {summary.points.map((p) => (
            <li key={p} style={{ marginBottom: 4 }}>
              {p}
            </li>
          ))}
        </ul>
      </section>

      <section className="section">
        <div className="section-head">
          <h2>2. Readiness by framework</h2>
        </div>
        <div className="table-wrap">
          <table className="ledger">
            <thead>
              <tr>
                <th scope="col">Framework</th>
                <th scope="col" className="num">
                  Score
                </th>
                <th scope="col" className="num">
                  Met
                </th>
                <th scope="col" className="num">
                  Partial
                </th>
                <th scope="col" className="num">
                  Not met
                </th>
                <th scope="col" className="num">
                  No control
                </th>
                <th scope="col" className="num">
                  Out of scope
                </th>
              </tr>
            </thead>
            <tbody>
              {FRAMEWORK_IDS.map((fw) => {
                const r = frameworks[fw];
                return (
                  <tr key={fw}>
                    <td>
                      {FRAMEWORK_META[fw].name}
                      <div className="sub">
                        {r.groups.map((g) => `${g.group.split(' ')[0]} ${g.score ?? 'n/a'}%`).join(', ')}
                      </div>
                    </td>
                    <td className="num mono">
                      <strong>{r.score}%</strong>
                    </td>
                    <td className="num mono">{r.counts.met + r.counts.documented}</td>
                    <td className="num mono">{r.counts.partial}</td>
                    <td className="num mono">{r.counts.unmet}</td>
                    <td className="num mono">{r.counts.uncovered}</td>
                    <td className="num mono">{r.counts.na}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>

      <section className="section report-section">
        <div className="section-head">
          <h2>3. Control matrix</h2>
          <span className="meta">{data.controls.length} controls</span>
        </div>
        <div className="table-wrap">
          <table className="ledger compact">
            <thead>
              <tr>
                <th scope="col">Control</th>
                <th scope="col">Status</th>
                <th scope="col">Last test</th>
                <th scope="col">HIPAA</th>
                <th scope="col">SOC 2</th>
                <th scope="col">ISO 27001</th>
                <th scope="col">CSF</th>
              </tr>
            </thead>
            <tbody>
              {data.controls.map((c) => {
                const ev = evals.get(c.id)!;
                return (
                  <tr key={c.id}>
                    <td>
                      <span className="mono">{c.id}</span> {c.title}
                      <div className="sub">{person(c.ownerId).name}</div>
                    </td>
                    <td className="nowrap">
                      <StatusMark status={ev.status} />
                    </td>
                    <td className="mono nowrap">
                      {ev.latestTest
                        ? `${ev.latestTest.testedAt} ${ev.latestTest.result}`
                        : c.applicable
                          ? 'none'
                          : 'n/a'}
                    </td>
                    <td className="mono" style={{ fontSize: 11 }}>
                      {c.mappings.hipaa.join(' ')}
                    </td>
                    <td className="mono" style={{ fontSize: 11 }}>
                      {c.mappings.soc2.join(' ')}
                    </td>
                    <td className="mono" style={{ fontSize: 11 }}>
                      {c.mappings.iso27001.join(' ')}
                    </td>
                    <td className="mono" style={{ fontSize: 11 }}>
                      {c.mappings.csf.join(' ')}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>

      <section className="section report-section">
        <div className="section-head">
          <h2>4. Exceptions</h2>
        </div>
        <h3 style={{ fontSize: 14, fontWeight: 600, margin: '8px 0' }}>
          4.1 Control tests with exceptions or failures ({failedTests.length})
        </h3>
        <div className="table-wrap">
          <table className="ledger compact">
            <tbody>
              {failedTests.map(({ c, ev }) => (
                <tr key={c.id}>
                  <td className="id" style={{ width: 90 }}>
                    {c.id}
                  </td>
                  <td>
                    {c.title}
                    <div className="sub">{ev.latestTest?.exceptions}</div>
                  </td>
                  <td className="num nowrap">{ev.latestTest?.result === 'fail' ? 'Fail' : 'Exceptions'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <h3 style={{ fontSize: 14, fontWeight: 600, margin: '20px 0 8px' }}>
          4.2 Stale or expired evidence ({lapsed.length})
        </h3>
        <div className="table-wrap">
          <table className="ledger compact">
            <tbody>
              {lapsed.map(({ e, f }) => (
                <tr key={e.id}>
                  <td className="id" style={{ width: 90 }}>
                    {e.id}
                  </td>
                  <td>
                    {e.title}
                    <div className="sub">Supports {e.controlIds.join(', ')}</div>
                  </td>
                  <td className={`num nowrap${f === 'expired' ? ' accent' : ''}`}>
                    {f === 'expired' ? `Expired ${expiryDate(e)}` : 'Stale'}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <h3 style={{ fontSize: 14, fontWeight: 600, margin: '20px 0 8px' }}>
          4.3 Requirements with no mapped control ({uncovered.length})
        </h3>
        <div className="table-wrap">
          <table className="ledger compact">
            <tbody>
              {uncovered.map(({ fw, r }) => (
                <tr key={`${fw}${r.requirement.id}`}>
                  <td style={{ width: 90 }}>{FRAMEWORK_META[fw].short}</td>
                  <td className="mono nowrap" style={{ width: 120 }}>
                    {r.requirement.id}
                  </td>
                  <td>{r.requirement.title}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <h3 style={{ fontSize: 14, fontWeight: 600, margin: '20px 0 8px' }}>
          4.4 Risks above appetite or formally accepted ({riskRows.length})
        </h3>
        <div className="table-wrap">
          <table className="ledger compact">
            <tbody>
              {riskRows.map(({ r, cur }) => (
                <tr key={r.id}>
                  <td className="id" style={{ width: 90 }}>
                    {r.id}
                  </td>
                  <td>
                    {r.title}
                    <div className="sub">
                      {r.treatment === 'accept'
                        ? `Accepted: ${r.treatmentPlan}`
                        : `Current residual ${cur}, target ${score(r.residual)}`}
                    </div>
                  </td>
                  <td className={`num mono${cur > RISK_APPETITE ? ' accent' : ''}`}>{cur}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      <section className="section">
        <div className="section-head">
          <h2>5. Open audit requests ({open.length})</h2>
        </div>
        <div className="table-wrap">
          <table className="ledger compact">
            <tbody>
              {open.map((r) => (
                <tr key={r.id}>
                  <td className="id" style={{ width: 90 }}>
                    {r.id}
                  </td>
                  <td>
                    {r.title}
                    <div className="sub">
                      {person(r.assigneeId).name} · due {r.dueAt}
                    </div>
                  </td>
                  <td className={`num nowrap${r.dueAt < today ? ' accent' : ''}`}>{REQ_STATUS[r.status]}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      <section className="section">
        <div className="section-head">
          <h2>Appendix: scoping decisions</h2>
        </div>
        <div className="table-wrap">
          <table className="ledger compact">
            <tbody>
              {data.decisions.map((d) => (
                <tr key={d.citation}>
                  <td className="mono nowrap" style={{ width: 150 }}>
                    {d.citation}
                  </td>
                  <td>
                    HIPAA addressable: {findRequirement('hipaa', d.citation)?.title}. {d.rationale}
                  </td>
                </tr>
              ))}
              {na.map((c) => (
                <tr key={c.id}>
                  <td className="mono nowrap">{c.id}</td>
                  <td>
                    {STATUS_LABEL.not_applicable}: {c.title}. {c.naJustification}
                  </td>
                </tr>
              ))}
              {soa.map((r) => (
                <tr key={r.id}>
                  <td className="mono nowrap">{r.id}</td>
                  <td>
                    {r.title}. {r.notApplicable}
                  </td>
                </tr>
              ))}
              {CATALOG.hipaa
                .filter((r) => r.notApplicable)
                .map((r) => (
                  <tr key={r.id}>
                    <td className="mono nowrap">{r.id}</td>
                    <td>
                      {r.title}. {r.notApplicable}
                    </td>
                  </tr>
                ))}
            </tbody>
          </table>
        </div>
        <p className="faint print-only" style={{ marginTop: 24, fontSize: 9 }}>
          Produced by Control Tower. Cedarline Health is a fictional organisation; all data is synthetic.
        </p>
      </section>
    </article>
  );
}
