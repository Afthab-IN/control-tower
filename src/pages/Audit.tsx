import { useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { useData } from '../app/store';
import { PEOPLE } from '../data/people';
import { addDays, formatDate, relativeDays } from '../domain/dates';
import { can, ROLE_LABEL } from '../domain/permissions';
import { freshness } from '../domain/status';
import type { AuditRequest, RequestStatus } from '../domain/types';
import { Dialog, Empty, FreshTag, PageHead, Person, Section, Segmented } from '../ui/components';
import { CommentBox } from '../ui/forms';
import { Thread } from './Thread';

export const REQ_STATUS: Record<RequestStatus, string> = {
  open: 'Open',
  responded: 'Awaiting auditor',
  accepted: 'Accepted',
  returned: 'Returned',
};

const ROLE_HELP = {
  admin:
    "You run the program: you can raise requests on the auditor's behalf and respond to any of them. Only the auditor can accept.",
  owner: 'You answer requests assigned to you by attaching evidence. You cannot raise or accept requests.',
  auditor:
    'You have read-only access to all program data. Raise requests, comment, and accept or return responses.',
};

export default function Audit() {
  const { id } = useParams();
  const { data, session, today } = useData();
  const [filter, setFilter] = useState<'active' | 'all' | 'mine'>('active');
  const [creating, setCreating] = useState(false);
  const selected = data.requests.find((r) => r.id === id) ?? null;
  const rows = data.requests.filter((r) => {
    if (filter === 'active') return r.status !== 'accepted';
    if (filter === 'mine') return r.assigneeId === session.personId || r.requestedById === session.personId;
    return true;
  });
  const counts = (Object.keys(REQ_STATUS) as RequestStatus[]).map((s) => ({
    s,
    n: data.requests.filter((r) => r.status === s).length,
  }));
  const late = data.requests.filter((r) => r.status !== 'accepted' && r.dueAt < today).length;

  return (
    <>
      <PageHead
        kicker={`SOC 2 Type II fieldwork · Halvorsen & Pike LLP`}
        title="Audit requests"
        actions={
          can(session, { type: 'request.create' }).allowed ? (
            <button type="button" className="btn primary" onClick={() => setCreating(true)}>
              New request
            </button>
          ) : null
        }
      >
        The PBC ("provided by client") list. The auditor asks, the control owner answers with evidence, and
        the auditor accepts or returns the response. Every step is written to the hash-chained activity log.
      </PageHead>

      <p className="note" style={{ marginBottom: 24 }} data-testid="role-help">
        Acting as <strong>{ROLE_LABEL[session.role]}</strong>. {ROLE_HELP[session.role]}
      </p>

      <div className="grid-12">
        <div className={selected ? 'span-5' : 'span-12'}>
          <div
            style={{
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
              flexWrap: 'wrap',
              gap: 12,
              marginBottom: 12,
            }}
          >
            <Segmented
              label="Request filter"
              value={filter}
              onChange={setFilter}
              options={[
                { value: 'active', label: 'Active' },
                { value: 'mine', label: 'Mine' },
                { value: 'all', label: 'All' },
              ]}
            />
            <span className="faint" style={{ fontSize: 12.5 }}>
              {counts.map((c) => `${c.n} ${REQ_STATUS[c.s].toLowerCase()}`).join(', ')}
              {late ? <span className="accent">, {late} past due</span> : null}
            </span>
          </div>
          {rows.length === 0 ? (
            <Empty title="No requests in this view." />
          ) : (
            <table className="ledger" data-testid="request-table">
              <thead>
                <tr>
                  <th scope="col">Request</th>
                  <th scope="col">Status</th>
                  <th scope="col" className="num">
                    Due
                  </th>
                </tr>
              </thead>
              <tbody>
                {rows.map((r) => {
                  const overdue = r.status !== 'accepted' && r.dueAt < today;
                  return (
                    <tr key={r.id} className={selected?.id === r.id ? 'is-selected' : ''}>
                      <td>
                        <Link className="row-link" to={`/audit/${r.id}`}>
                          {r.title}
                        </Link>
                        <div className="sub">
                          <span className="mono">{r.id}</span> · <Person id={r.assigneeId} />
                          {r.controlId ? (
                            <>
                              {' '}
                              · <span className="mono">{r.controlId}</span>
                            </>
                          ) : null}
                        </div>
                      </td>
                      <td className={`nowrap${r.status === 'returned' ? ' accent' : ''}`}>
                        {REQ_STATUS[r.status]}
                      </td>
                      <td className={`num mono nowrap${overdue ? ' accent' : ''}`}>
                        {r.dueAt}
                        {overdue ? <div className="sub accent">overdue</div> : null}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          )}
        </div>
        {selected ? (
          <div className="span-7">
            <RequestDetail key={selected.id} req={selected} />
          </div>
        ) : null}
      </div>

      <NewRequest open={creating} onClose={() => setCreating(false)} />
    </>
  );
}

function RequestDetail({ req }: { req: AuditRequest }) {
  const { data, session, repo, run, today } = useData();
  const control = req.controlId ? data.controls.find((c) => c.id === req.controlId) : undefined;
  const attached = data.evidence.filter((e) => req.evidenceIds.includes(e.id));
  const comments = data.comments.filter((c) => c.targetType === 'request' && c.targetId === req.id);
  const respondGate = can(session, { type: 'request.respond', request: req });
  const reviewGate = can(session, { type: 'request.review', request: req });
  const candidates = data.evidence.filter((e) =>
    req.controlId ? e.controlIds.includes(req.controlId) : true,
  );
  const [picked, setPicked] = useState<string[]>(req.evidenceIds);
  const [response, setResponse] = useState(req.response ?? '');
  const [note, setNote] = useState('');
  const overdue = req.status !== 'accepted' && req.dueAt < today;

  return (
    <section aria-labelledby="req-title" style={{ borderTop: '2px solid var(--ink)', paddingTop: 14 }}>
      <div className="page-kicker">
        {req.id} · {REQ_STATUS[req.status]}
      </div>
      <h2 id="req-title" style={{ fontSize: 21, fontWeight: 500, letterSpacing: '-0.01em' }}>
        {req.title}
      </h2>
      <p className="muted" style={{ marginTop: 8 }}>
        {req.detail}
      </p>
      <dl className="kv" style={{ marginTop: 16 }}>
        <dt>Requested by</dt>
        <dd>
          <Person id={req.requestedById} withTitle />
        </dd>
        <dt>Assigned to</dt>
        <dd>
          <Person id={req.assigneeId} withTitle />
        </dd>
        <dt>Control</dt>
        <dd>
          {control ? (
            <Link to={`/controls/${control.id}`}>
              {control.id} {control.title}
            </Link>
          ) : (
            <span className="faint">General</span>
          )}
        </dd>
        <dt>Due</dt>
        <dd className={overdue ? 'accent' : ''}>
          {formatDate(req.dueAt)} ({relativeDays(today, req.dueAt)})
        </dd>
      </dl>

      <Section title="Response">
        {req.response ? <p>{req.response}</p> : <p className="faint">No response yet.</p>}
        {attached.length ? (
          <table className="ledger compact" style={{ marginTop: 8 }}>
            <tbody>
              {attached.map((e) => (
                <tr key={e.id}>
                  <td className="id" style={{ width: 70 }}>
                    {e.id}
                  </td>
                  <td>
                    <Link to={`/evidence?focus=${e.id}`}>{e.title}</Link>
                  </td>
                  <td className="num">
                    <FreshTag f={freshness(e, today)} />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        ) : null}
      </Section>

      {respondGate.allowed && req.status !== 'responded' ? (
        <Section title={req.status === 'returned' ? 'Respond again' : 'Respond with evidence'}>
          <form
            style={{ display: 'grid', gap: 12 }}
            onSubmit={async (e) => {
              e.preventDefault();
              await run(
                () => repo.respondRequest(session, req.id, response, picked),
                `Response sent for ${req.id}.`,
              );
            }}
          >
            <fieldset className="field" style={{ border: 0, padding: 0, margin: 0 }}>
              <legend>Evidence to provide</legend>
              {candidates.length === 0 ? (
                <span className="faint">
                  No evidence on this control yet. Add it from the control page first.
                </span>
              ) : (
                <div className="checks">
                  {candidates.map((e) => (
                    <label key={e.id}>
                      <input
                        type="checkbox"
                        checked={picked.includes(e.id)}
                        onChange={(ev) =>
                          setPicked((p) => (ev.target.checked ? [...p, e.id] : p.filter((x) => x !== e.id)))
                        }
                      />
                      <span className="mono">{e.id}</span> {e.title} <FreshTag f={freshness(e, today)} />
                    </label>
                  ))}
                </div>
              )}
            </fieldset>
            <label className="field">
              <span>Response note</span>
              <textarea className="textarea" value={response} onChange={(e) => setResponse(e.target.value)} />
            </label>
            <div>
              <button type="submit" className="btn primary">
                Send response
              </button>
            </div>
          </form>
        </Section>
      ) : null}

      {session.role === 'auditor' && req.status === 'responded' ? (
        <Section title="Review response">
          <label className="field">
            <span>Note to the owner</span>
            <textarea
              className="textarea"
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder="Required when returning"
            />
          </label>
          <div style={{ display: 'flex', gap: 8, marginTop: 10 }}>
            <button
              type="button"
              className="btn primary"
              disabled={!reviewGate.allowed}
              onClick={() =>
                run(() => repo.reviewRequest(session, req.id, 'accepted', note), `${req.id} accepted.`)
              }
            >
              Accept
            </button>
            <button
              type="button"
              className="btn danger"
              disabled={!reviewGate.allowed}
              onClick={() =>
                run(
                  () => repo.reviewRequest(session, req.id, 'returned', note),
                  `${req.id} returned to the owner.`,
                )
              }
            >
              Return
            </button>
          </div>
        </Section>
      ) : null}

      {!respondGate.allowed && session.role !== 'auditor' && req.status !== 'accepted' ? (
        <p className="note" style={{ marginTop: 20 }}>
          {respondGate.reason}
        </p>
      ) : null}

      <Section title="Discussion">
        <Thread comments={comments} />
        <CommentBox targetType="request" targetId={req.id} />
      </Section>
    </section>
  );
}

function NewRequest({ open, onClose }: { open: boolean; onClose: () => void }) {
  const { data, session, repo, run, today } = useData();
  const navigate = useNavigate();
  const [controlId, setControlId] = useState('');
  const [assignee, setAssignee] = useState('p-marcus');
  return (
    <Dialog open={open} onClose={onClose} title="New audit request" kicker="Provided by client list">
      <form
        className="form-grid"
        onSubmit={async (e) => {
          e.preventDefault();
          const fd = new FormData(e.currentTarget);
          let createdId = '';
          const ok = await run(async () => {
            const r = await repo.createRequest(session, {
              title: String(fd.get('title')),
              detail: String(fd.get('detail')),
              ...(controlId ? { controlId } : {}),
              assigneeId: assignee,
              dueAt: String(fd.get('due')),
            });
            createdId = r.id;
          }, 'Request raised.');
          if (ok) {
            onClose();
            navigate(`/audit/${createdId}`);
          }
        }}
      >
        <label className="field full">
          <span>What do you need?</span>
          <input
            className="input"
            name="title"
            required
            minLength={5}
            placeholder="Population of new hires with access grant dates"
          />
        </label>
        <label className="field full">
          <span>Detail</span>
          <textarea className="textarea" name="detail" />
        </label>
        <label className="field">
          <span>Control</span>
          <select
            className="select"
            name="control"
            value={controlId}
            onChange={(e) => {
              setControlId(e.target.value);
              const c = data.controls.find((x) => x.id === e.target.value);
              if (c) setAssignee(c.ownerId);
            }}
          >
            <option value="">General request</option>
            {data.controls
              .filter((c) => c.applicable)
              .map((c) => (
                <option key={c.id} value={c.id}>
                  {c.id} {c.title}
                </option>
              ))}
          </select>
        </label>
        <label className="field">
          <span>Assign to</span>
          <select className="select" value={assignee} onChange={(e) => setAssignee(e.target.value)}>
            {PEOPLE.filter((p) => p.roles.includes('owner')).map((p) => (
              <option key={p.id} value={p.id}>
                {p.name}
              </option>
            ))}
          </select>
          <span className="hint">Defaults to the control owner.</span>
        </label>
        <label className="field">
          <span>Due</span>
          <input className="input" type="date" name="due" required defaultValue={addDays(today, 10)} />
        </label>
        <div className="form-actions full">
          <button type="button" className="btn" onClick={onClose}>
            Cancel
          </button>
          <button type="submit" className="btn primary">
            Raise request
          </button>
        </div>
      </form>
    </Dialog>
  );
}
