import { useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { useData } from '../app/store';
import { DOMAINS } from '../data/controls';
import { PEOPLE } from '../data/people';
import { FRAMEWORK_META, findRequirement } from '../domain/catalog';
import { formatDate } from '../domain/dates';
import { can } from '../domain/permissions';
import { band, BAND_LABEL, currentResidual, score } from '../domain/risk';
import { expiryDate, freshness, refreshDate } from '../domain/status';
import { FRAMEWORK_IDS, type Evidence } from '../domain/types';
import { Cite, Dialog, Empty, FreshTag, PageHead, Person, Section, StatusMark } from '../ui/components';
import { Attachments, CommentBox, EvidenceDialog, RefreshDialog, TestDialog, TYPE_LABEL } from '../ui/forms';
import { Thread } from './Thread';

const CADENCES = [
  { v: 30, l: 'Monthly' },
  { v: 90, l: 'Quarterly' },
  { v: 182, l: 'Semiannual' },
  { v: 365, l: 'Annual' },
];

export default function ControlDetail() {
  const { id = '' } = useParams();
  const { data, evals, session, today } = useData();
  const control = data.controls.find((c) => c.id === id);
  const [adding, setAdding] = useState(false);
  const [testing, setTesting] = useState(false);
  const [editing, setEditing] = useState(false);
  const [refreshing, setRefreshing] = useState<Evidence | null>(null);

  if (!control) {
    return (
      <>
        <PageHead title="Control not found" kicker={id} />
        <Empty title={`There is no control called ${id}.`}>
          <Link to="/controls">Back to the control library</Link>
        </Empty>
      </>
    );
  }

  const ev = evals.get(control.id)!;
  const evidence = data.evidence.filter((e) => e.controlIds.includes(control.id));
  const tests = data.tests
    .filter((t) => t.controlId === control.id)
    .sort((a, b) => b.testedAt.localeCompare(a.testedAt));
  const risks = data.risks.filter((r) => r.controlIds.includes(control.id));
  const requests = data.requests.filter((r) => r.controlId === control.id);
  const comments = data.comments.filter((c) => c.targetType === 'control' && c.targetId === control.id);
  const canAdd = can(session, { type: 'evidence.create', controls: [control] }).allowed && control.applicable;
  const testGate = can(session, { type: 'test.record', control });
  const canEdit = can(session, { type: 'control.edit', control }).allowed;
  const total = FRAMEWORK_IDS.reduce((s, f) => s + control.mappings[f].length, 0);

  return (
    <>
      <PageHead
        kicker={`${control.id} · ${DOMAINS[control.domain]}`}
        title={control.title}
        actions={
          <>
            {canEdit ? (
              <button type="button" className="btn" onClick={() => setEditing(true)}>
                Edit control
              </button>
            ) : null}
            {control.applicable && session.role === 'admin' ? (
              <button
                type="button"
                className="btn"
                onClick={() => setTesting(true)}
                aria-disabled={!testGate.allowed}
                title={testGate.reason}
              >
                Record test
              </button>
            ) : null}
            {canAdd ? (
              <button type="button" className="btn primary" onClick={() => setAdding(true)}>
                Add evidence
              </button>
            ) : null}
          </>
        }
      >
        {control.statement}
      </PageHead>

      <div className="grid-12">
        <div className="span-5">
          <div className="label">Computed status</div>
          <div style={{ fontSize: 26, fontWeight: 400, margin: '6px 0 12px' }} data-testid="control-status">
            <StatusMark status={ev.status} />
          </div>
          {ev.reasons.length ? (
            <ul className="reasons" aria-label="Why this status">
              {ev.reasons.map((r, i) => (
                <li key={i} className={r.blocking ? 'blocking' : ''}>
                  {r.text}
                </li>
              ))}
            </ul>
          ) : (
            <p className="note">All evidence is current and the latest test passed.</p>
          )}
        </div>
        <div className="span-7">
          <dl className="kv">
            <dt>Owner</dt>
            <dd>
              <Person id={control.ownerId} withTitle />
            </dd>
            <dt>Test cadence</dt>
            <dd>
              Every {control.testCadenceDays} days
              {ev.nextTestDue ? (
                <span className={ev.testCurrent ? 'faint' : 'accent'}>
                  {' '}
                  · next due {formatDate(ev.nextTestDue)}
                </span>
              ) : null}
            </dd>
            <dt>Next evidence refresh</dt>
            <dd>
              {ev.nextEvidenceDue ? (
                formatDate(ev.nextEvidenceDue)
              ) : (
                <span className="faint">None scheduled</span>
              )}
            </dd>
            <dt>Requirements</dt>
            <dd>
              Supports <strong>{total}</strong> requirements across{' '}
              {FRAMEWORK_IDS.filter((f) => control.mappings[f].length).length} frameworks
            </dd>
          </dl>
        </div>
      </div>

      <Section title="Crosswalk" meta="One control, many requirements">
        <div className="table-wrap">
          <table className="ledger">
            <thead>
              <tr>
                <th scope="col" style={{ width: 160 }}>
                  Framework
                </th>
                <th scope="col">Requirement</th>
              </tr>
            </thead>
            <tbody>
              {FRAMEWORK_IDS.map((fw) => (
                <tr key={fw}>
                  <td>
                    <Link to={`/frameworks/${fw}`}>{FRAMEWORK_META[fw].short}</Link>
                  </td>
                  <td>
                    {control.mappings[fw].length === 0 ? (
                      <span className="faint">Not mapped</span>
                    ) : (
                      <div style={{ display: 'grid', gap: 4 }}>
                        {control.mappings[fw].map((rid) => {
                          const req = findRequirement(fw, rid);
                          return (
                            <div
                              key={rid}
                              style={{
                                display: 'grid',
                                gridTemplateColumns: 'minmax(150px, auto) 1fr',
                                gap: 12,
                              }}
                            >
                              <Cite framework={fw} id={rid} />
                              <span>
                                {req?.title}
                                {req?.hipaa ? (
                                  <span className="faint">
                                    {' '}
                                    · {req.hipaa === 'R' ? 'Required' : 'Addressable'}
                                  </span>
                                ) : null}
                              </span>
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Section>

      <Section title="Evidence" meta={`${evidence.length} item${evidence.length === 1 ? '' : 's'}`}>
        {!control.applicable ? (
          <p className="note">{control.naJustification}</p>
        ) : evidence.length === 0 ? (
          <Empty title="No evidence yet. This control counts as not implemented until something is collected.">
            {canAdd ? (
              <button type="button" className="btn small" onClick={() => setAdding(true)}>
                Add the first item
              </button>
            ) : (
              <span className="faint">The control owner or a Compliance Admin can add evidence.</span>
            )}
          </Empty>
        ) : (
          <div className="table-wrap">
            <table className="ledger">
              <thead>
                <tr>
                  <th scope="col">Item</th>
                  <th scope="col">Freshness</th>
                  <th scope="col" className="hide-sm">
                    Collected
                  </th>
                  <th scope="col" className="hide-sm">
                    Refresh by
                  </th>
                  <th scope="col">Files</th>
                  <th scope="col">
                    <span className="sr-only">Actions</span>
                  </th>
                </tr>
              </thead>
              <tbody>
                {evidence.map((e) => {
                  const f = freshness(e, today);
                  const canUpdate = can(session, {
                    type: 'evidence.update',
                    evidence: e,
                    controls: data.controls.filter((c) => e.controlIds.includes(c.id)),
                  }).allowed;
                  return (
                    <tr key={e.id}>
                      <td>
                        <Link to={`/evidence?focus=${e.id}`} className="row-link">
                          {e.title}
                        </Link>
                        <div className="sub">
                          <span className="mono">{e.id}</span> · {TYPE_LABEL[e.type]} · {e.source}
                          {e.controlIds.length > 1
                            ? ` · also supports ${e.controlIds.filter((x) => x !== control.id).join(', ')}`
                            : ''}
                        </div>
                      </td>
                      <td>
                        <FreshTag f={f} />
                      </td>
                      <td className="mono hide-sm nowrap">{e.collectedAt}</td>
                      <td className="mono hide-sm nowrap">
                        {refreshDate(e)}
                        <div className="sub">expires {expiryDate(e)}</div>
                      </td>
                      <td>
                        <Attachments evidence={e} />
                      </td>
                      <td className="num">
                        {canUpdate ? (
                          <button type="button" className="btn small" onClick={() => setRefreshing(e)}>
                            Refresh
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
      </Section>

      <Section title="Test history" meta={`${tests.length} test${tests.length === 1 ? '' : 's'}`}>
        {tests.length === 0 ? (
          <Empty title="Never tested.">
            <span className="faint">
              A control cannot be Implemented until its operating effectiveness has been tested.
            </span>
          </Empty>
        ) : (
          <div className="table-wrap">
            <table className="ledger">
              <thead>
                <tr>
                  <th scope="col">Date</th>
                  <th scope="col">Procedure and sample</th>
                  <th scope="col">Result</th>
                  <th scope="col" className="hide-sm">
                    Tester
                  </th>
                </tr>
              </thead>
              <tbody>
                {tests.map((t) => (
                  <tr key={t.id}>
                    <td className="mono nowrap">
                      {t.testedAt}
                      <div className="sub">{t.id}</div>
                    </td>
                    <td>
                      {t.procedure}
                      <div className="sub">Sample: {t.sample}</div>
                      {t.exceptions ? <div className="sub accent">{t.exceptions}</div> : null}
                    </td>
                    <td className={t.result === 'pass' ? '' : 'accent'}>
                      {t.result === 'pass' ? 'Pass' : t.result === 'fail' ? 'Fail' : 'Exceptions'}
                    </td>
                    <td className="hide-sm">
                      <Person id={t.testerId} />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Section>

      <div className="grid-12">
        <div className="span-6">
          <Section title="Linked risks">
            {risks.length === 0 ? (
              <p className="faint">No risks reference this control.</p>
            ) : (
              <table className="ledger compact">
                <tbody>
                  {risks.map((r) => {
                    const s = score(currentResidual(r, evals));
                    return (
                      <tr key={r.id}>
                        <td className="id" style={{ width: 52 }}>
                          {r.id}
                        </td>
                        <td>
                          <Link to={`/risks?focus=${r.id}`} className="row-link">
                            {r.title}
                          </Link>
                        </td>
                        <td className="num">
                          <span className={`band ${band(s)}`}>
                            {s} {BAND_LABEL[band(s)]}
                          </span>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            )}
          </Section>
        </div>
        <div className="span-6">
          <Section title="Audit requests">
            {requests.length === 0 ? (
              <p className="faint">No auditor requests for this control.</p>
            ) : (
              <table className="ledger compact">
                <tbody>
                  {requests.map((r) => (
                    <tr key={r.id}>
                      <td className="id" style={{ width: 70 }}>
                        {r.id}
                      </td>
                      <td>
                        <Link to={`/audit/${r.id}`} className="row-link">
                          {r.title}
                        </Link>
                      </td>
                      <td className="num faint">{r.status}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </Section>
        </div>
      </div>

      <Section title="Comments">
        <Thread comments={comments} />
        <CommentBox targetType="control" targetId={control.id} />
      </Section>

      <EvidenceDialog open={adding} onClose={() => setAdding(false)} presetControlId={control.id} />
      <TestDialog control={control} open={testing} onClose={() => setTesting(false)} />
      <RefreshDialog evidence={refreshing} onClose={() => setRefreshing(null)} />
      <EditControl open={editing} onClose={() => setEditing(false)} controlId={control.id} />
    </>
  );
}

function EditControl({
  open,
  onClose,
  controlId,
}: {
  open: boolean;
  onClose: () => void;
  controlId: string;
}) {
  const { data, session, repo, run } = useData();
  const c = data.controls.find((x) => x.id === controlId)!;
  return (
    <Dialog open={open} onClose={onClose} title="Edit control" kicker={c.id} variant="modal">
      <form
        className="form-grid"
        onSubmit={async (e) => {
          e.preventDefault();
          const fd = new FormData(e.currentTarget);
          const applicable = fd.get('applicable') === 'yes';
          const ok = await run(
            () =>
              repo.editControl(session, c.id, {
                ownerId: String(fd.get('owner')),
                testCadenceDays: Number(fd.get('cadence')),
                applicable,
                ...(applicable ? {} : { naJustification: String(fd.get('na') ?? '') }),
              }),
            `${c.id} updated.`,
          );
          if (ok) onClose();
        }}
      >
        <label className="field">
          <span>Owner</span>
          <select className="select" name="owner" defaultValue={c.ownerId}>
            {PEOPLE.filter((p) => p.roles.includes('owner')).map((p) => (
              <option key={p.id} value={p.id}>
                {p.name}
              </option>
            ))}
          </select>
        </label>
        <label className="field">
          <span>Test cadence</span>
          <select className="select" name="cadence" defaultValue={c.testCadenceDays}>
            {CADENCES.map((x) => (
              <option key={x.v} value={x.v}>
                {x.l} ({x.v} days)
              </option>
            ))}
          </select>
        </label>
        <label className="field full">
          <span>Applicability</span>
          <select className="select" name="applicable" defaultValue={c.applicable ? 'yes' : 'no'}>
            <option value="yes">Applicable</option>
            <option value="no">Not applicable</option>
          </select>
        </label>
        <label className="field full">
          <span>Not applicable justification</span>
          <textarea className="textarea" name="na" defaultValue={c.naJustification ?? ''} />
          <span className="hint">
            Required when the control is marked not applicable. Auditors read this.
          </span>
        </label>
        <div className="form-actions full">
          <button type="button" className="btn" onClick={onClose}>
            Cancel
          </button>
          <button type="submit" className="btn primary">
            Save
          </button>
        </div>
      </form>
    </Dialog>
  );
}
