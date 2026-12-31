import { Fragment, useEffect, useMemo, useState } from 'react';
import { Link, NavLink, useLocation, useParams } from 'react-router-dom';
import { useData } from '../app/store';
import { CATALOG, FRAMEWORK_META } from '../domain/catalog';
import { computeGaps, EFFORT_LABEL } from '../domain/gaps';
import type { RequirementState } from '../domain/readiness';
import { FRAMEWORK_IDS, type FrameworkId } from '../domain/types';
import { Cite, DistBar, PageHead, ReqMark, Section, Segmented, StatusMark } from '../ui/components';

const NOT_MET: RequirementState[] = ['partial', 'unmet', 'uncovered'];

export default function Frameworks() {
  const params = useParams();
  const fw: FrameworkId = FRAMEWORK_IDS.includes(params.fw as FrameworkId)
    ? (params.fw as FrameworkId)
    : 'soc2';
  const { data, evals, frameworks } = useData();
  const [show, setShow] = useState<'all' | 'gaps'>('all');
  const [gapScope, setGapScope] = useState<'framework' | 'all'>('framework');
  const loc = useLocation();
  const result = frameworks[fw];
  const meta = FRAMEWORK_META[fw];
  const byId = useMemo(() => new Map(data.controls.map((c) => [c.id, c])), [data.controls]);
  const gaps = useMemo(
    () => computeGaps(data.controls, evals, data.risks, gapScope === 'framework' ? fw : undefined),
    [data.controls, data.risks, evals, fw, gapScope],
  );
  const decisions = new Map(data.decisions.map((d) => [d.citation, d]));

  useEffect(() => {
    if (loc.hash === '#gaps') document.getElementById('gaps')?.scrollIntoView();
  }, [loc.hash]);

  const rows = result.requirements.filter((r) => show === 'all' || NOT_MET.includes(r.state));
  const groups = [...new Set(rows.map((r) => r.requirement.group))];
  const met = result.counts.met + result.counts.documented;

  return (
    <>
      <PageHead kicker="Framework readiness" title={meta.name}>
        Scores are the average of requirement scores. A requirement scores the average of its mapped controls
        (Implemented 1, Partial 0.5, Not implemented 0). Requirements with no mapped control score 0;
        out-of-scope ones are excluded.
      </PageHead>

      <nav className="tabs" aria-label="Frameworks">
        {FRAMEWORK_IDS.map((f) => (
          <NavLink key={f} to={`/frameworks/${f}`} aria-current={f === fw ? 'page' : undefined}>
            {FRAMEWORK_META[f].short} <span className="faint mono">{frameworks[f].score}%</span>
          </NavLink>
        ))}
      </nav>

      <div className="grid-12">
        <div className="span-4">
          <div className="label">{meta.edition}</div>
          <div
            className={`numeral${(result.score ?? 0) < 60 ? ' alert' : ''}`}
            style={{ fontSize: 104, marginTop: 10 }}
            data-testid="fw-score"
          >
            {result.score}
            <sup>%</sup>
          </div>
          <p className="muted" style={{ marginTop: 14 }}>
            {met} of {result.inScope} {meta.unit} fully met. {result.counts.partial} partial,{' '}
            {result.counts.unmet} not met, {result.counts.uncovered} with no control mapped
            {result.counts.na ? `, ${result.counts.na} out of scope` : ''}.
          </p>
          <div style={{ marginTop: 14 }}>
            <DistBar
              label={`${meta.short} requirement states`}
              parts={[
                { key: 'met', value: met, label: 'met' },
                { key: 'partial', value: result.counts.partial, label: 'partial' },
                { key: 'unmet', value: result.counts.unmet, label: 'not met' },
                { key: 'uncovered', value: result.counts.uncovered, label: 'no control' },
              ]}
            />
          </div>
        </div>
        <div className="span-8">
          <table className="ledger">
            <thead>
              <tr>
                <th scope="col">Area</th>
                <th scope="col" className="num">
                  Met
                </th>
                <th scope="col" style={{ width: '36%' }}>
                  <span className="sr-only">Bar</span>
                </th>
                <th scope="col" className="num">
                  Score
                </th>
              </tr>
            </thead>
            <tbody>
              {result.groups.map((g) => (
                <tr key={g.group}>
                  <td>
                    <a href={`#g-${slug(g.group)}`}>{g.group}</a>
                  </td>
                  <td className="num mono">
                    {g.met}/{g.total}
                  </td>
                  <td style={{ verticalAlign: 'middle' }}>
                    <span
                      className="lever"
                      style={{
                        width: `${g.score ?? 0}%`,
                        background: (g.score ?? 0) < 60 ? 'var(--accent)' : undefined,
                      }}
                    />
                  </td>
                  <td className={`num mono${(g.score ?? 0) < 60 ? ' accent' : ''}`}>
                    {g.score === null ? 'n/a' : `${g.score}%`}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      <Section
        title={`Requirements (${CATALOG[fw].length})`}
        meta={
          <Segmented
            label="Requirement filter"
            value={show}
            onChange={setShow}
            options={[
              { value: 'all', label: 'All' },
              { value: 'gaps', label: 'Not fully met' },
            ]}
          />
        }
      >
        <div className="table-wrap">
          <table className="ledger responsive-records requirement-records" data-testid="req-table">
            <thead>
              <tr>
                <th scope="col">Citation</th>
                <th scope="col">Requirement</th>
                <th scope="col">State</th>
                <th scope="col">Satisfied by</th>
              </tr>
            </thead>
            <tbody>
              {groups.map((g) => (
                <Fragment key={g}>
                  <tr id={`g-${slug(g)}`}>
                    <th
                      scope="rowgroup"
                      colSpan={4}
                      style={{ paddingTop: 18, color: 'var(--ink)', fontSize: 12 }}
                    >
                      {g}
                    </th>
                  </tr>
                  {rows
                    .filter((r) => r.requirement.group === g)
                    .map((r) => (
                      <tr key={r.requirement.id}>
                        <td className="nowrap" data-label="Citation">
                          <Cite framework={fw} id={r.requirement.id} />
                        </td>
                        <td data-label="Requirement">
                          {r.requirement.title}
                          {r.requirement.standard ? (
                            <div className="sub">{r.requirement.standard}</div>
                          ) : null}
                          {r.note ? <div className="sub">{r.note}</div> : null}
                          {r.state === 'documented' && decisions.get(r.requirement.id) ? (
                            <div className="sub">
                              Addressable decision recorded {decisions.get(r.requirement.id)!.decidedAt}
                            </div>
                          ) : null}
                        </td>
                        <td className="nowrap" data-label="State">
                          <ReqMark state={r.state} />
                        </td>
                        <td data-label="Satisfied by">
                          <div style={{ display: 'grid', gap: 3 }}>
                            {r.controlIds.map((cid) => {
                              const c = byId.get(cid);
                              const e = evals.get(cid);
                              return c && e ? (
                                <Link
                                  key={cid}
                                  to={`/controls/${cid}`}
                                  style={{ textDecoration: 'none' }}
                                  className="nowrap"
                                >
                                  <StatusMark status={e.status} label={false} />{' '}
                                  <span className="mono">{cid}</span>{' '}
                                  <span className="faint hide-sm">{c.title}</span>
                                </Link>
                              ) : null;
                            })}
                            {r.controlIds.length === 0 && r.state === 'uncovered' ? (
                              <span className="accent">Needs a control</span>
                            ) : null}
                          </div>
                        </td>
                      </tr>
                    ))}
                </Fragment>
              ))}
            </tbody>
          </table>
        </div>
      </Section>

      <Section
        id="gaps"
        title="Prioritised gap list"
        meta={
          <Segmented
            label="Gap scope"
            value={gapScope}
            onChange={setGapScope}
            options={[
              { value: 'framework', label: meta.short },
              { value: 'all', label: 'All frameworks' },
            ]}
          />
        }
      >
        <p className="faint" style={{ fontSize: 12.5, marginBottom: 10 }}>
          Priority = exposure (highest current residual risk of linked risks, 4 if none) x (1 + requirements
          supported / 10) / effort (1 refresh, 2 test work, 3 build).
        </p>
        <div className="table-wrap">
          <table className="ledger responsive-records gap-records" data-testid="gap-table">
            <thead>
              <tr>
                <th scope="col" className="num">
                  #
                </th>
                <th scope="col">Control</th>
                <th scope="col">Status</th>
                <th scope="col">Next action</th>
                <th scope="col" className="num">
                  Exposure
                </th>
                <th scope="col" className="num hide-sm">
                  Reqs
                </th>
                <th scope="col" className="num">
                  Effort
                </th>
                <th scope="col" className="num">
                  Priority
                </th>
              </tr>
            </thead>
            <tbody>
              {gaps.map((g, i) => {
                const c = byId.get(g.controlId)!;
                return (
                  <tr key={g.controlId}>
                    <td className="num mono faint" data-label="Rank">
                      {i + 1}
                    </td>
                    <td data-label="Control">
                      <Link className="row-link" to={`/controls/${c.id}`}>
                        {c.title}
                      </Link>
                      <div className="sub">
                        <span className="mono">{c.id}</span>
                        {g.riskIds.length ? ` · risks ${g.riskIds.join(', ')}` : ''}
                      </div>
                    </td>
                    <td data-label="Status">
                      <StatusMark status={g.status} />
                    </td>
                    <td data-label="Next action">{g.action}</td>
                    <td data-label="Exposure" className={`num mono${g.exposure >= 10 ? ' accent' : ''}`}>
                      {g.exposure}
                    </td>
                    <td className="num mono hide-sm" data-label="Requirements">
                      {g.breadth}
                    </td>
                    <td className="num" data-label="Effort">
                      {EFFORT_LABEL[g.effort]}
                    </td>
                    <td className="num mono" data-label="Priority">
                      <strong style={{ fontWeight: 500 }}>{g.priority.toFixed(1)}</strong>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </Section>
    </>
  );
}

function slug(s: string) {
  return s.toLowerCase().replace(/[^a-z0-9]+/g, '-');
}
