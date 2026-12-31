import { useMemo, useState, type FormEvent } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { useData } from '../app/store';
import { PEOPLE } from '../data/people';
import { addDays, formatDate } from '../domain/dates';
import { can } from '../domain/permissions';
import {
  band,
  BAND_LABEL,
  controlEffectiveness,
  currentResidual,
  heatmap,
  IMPACT_LABELS,
  LIKELIHOOD_LABELS,
  RISK_APPETITE,
  riskFlags,
  score,
  validateRisk,
  type HeatMode,
} from '../domain/risk';
import type { Rating, Risk, Treatment } from '../domain/types';
import { Dialog, Empty, PageHead, Person, Section, Segmented, StatusMark } from '../ui/components';
import { CommentBox } from '../ui/forms';
import { Thread } from './Thread';

const TREATMENTS: Treatment[] = ['mitigate', 'accept', 'transfer', 'avoid'];
const T_LABEL: Record<Treatment, string> = {
  mitigate: 'Mitigate',
  accept: 'Accept',
  transfer: 'Transfer',
  avoid: 'Avoid',
};

function RatingCell({ r }: { r: Rating }) {
  const s = score(r);
  return (
    <span className={`band ${band(s)}`} title={`Likelihood ${r.likelihood} x impact ${r.impact}`}>
      {s} {BAND_LABEL[band(s)]}
    </span>
  );
}

export default function Risks() {
  const { data, evals, session, today } = useData();
  const [params, setParams] = useSearchParams();
  const [mode, setMode] = useState<HeatMode>('current');
  const [cell, setCell] = useState<[number, number] | null>(null);
  const [editing, setEditing] = useState<Risk | 'new' | null>(null);
  const focus = params.get('focus');
  const selected = data.risks.find((r) => r.id === focus) ?? null;
  const grid = useMemo(() => heatmap(data.risks, mode, evals), [data.risks, mode, evals]);
  const inCell = cell ? new Set(grid[cell[0]]![cell[1]]) : null;
  const rows = data.risks.filter((r) => !inCell || inCell.has(r.id));
  const above = data.risks.filter((r) => riskFlags(r, evals, today).aboveAppetite).length;
  const overdue = data.risks.filter((r) => riskFlags(r, evals, today).reviewOverdue).length;
  const drift = data.risks.filter((r) => riskFlags(r, evals, today).drift).length;

  const open = (id: string | null) => {
    const next = new URLSearchParams(params);
    if (id) next.set('focus', id);
    else next.delete('focus');
    setParams(next, { replace: true });
  };

  return (
    <>
      <PageHead
        kicker={`${data.risks.length} risks · appetite ${RISK_APPETITE} (Moderate)`}
        title="Risk register"
        actions={
          can(session, { type: 'risk.edit' }).allowed ? (
            <button type="button" className="btn primary" onClick={() => setEditing('new')}>
              New risk
            </button>
          ) : null
        }
      >
        Current residual risk is computed: a risk reaches its target rating only when its linked controls are
        implemented. Weak controls slide it back toward its inherent rating.
      </PageHead>

      <div className="grid-12">
        <div className="span-6">
          <div
            style={{
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
              marginBottom: 12,
              gap: 12,
              flexWrap: 'wrap',
            }}
          >
            <Segmented
              label="Heat map rating"
              value={mode}
              onChange={(m) => {
                setMode(m);
                setCell(null);
              }}
              options={[
                { value: 'current', label: 'Current residual' },
                { value: 'inherent', label: 'Inherent' },
                { value: 'target', label: 'Target' },
              ]}
            />
            {cell ? (
              <button type="button" className="btn small" onClick={() => setCell(null)}>
                Clear cell filter
              </button>
            ) : null}
          </div>
          <div
            className="heat"
            role="group"
            aria-label={`Heat map, ${mode} rating. Rows are likelihood, columns are impact.`}
          >
            {[5, 4, 3, 2, 1].map((l) => (
              <div key={l} style={{ display: 'contents' }}>
                <div className="heat-axis" title={LIKELIHOOD_LABELS[l - 1]}>
                  {l}
                </div>
                {[1, 2, 3, 4, 5].map((i) => {
                  const ids = grid[l - 1]![i - 1]!;
                  const b = band(l * i);
                  const pressed = !!cell && cell[0] === l - 1 && cell[1] === i - 1;
                  return (
                    <button
                      key={i}
                      type="button"
                      className={`heat-cell ${b}${ids.length ? '' : ' empty-cell'}`}
                      aria-pressed={pressed}
                      aria-label={`Likelihood ${l} ${LIKELIHOOD_LABELS[l - 1]}, impact ${i} ${IMPACT_LABELS[i - 1]}: ${ids.length} risk${ids.length === 1 ? '' : 's'}${ids.length ? ` (${ids.join(', ')})` : ''}`}
                      onClick={() => setCell(pressed ? null : [l - 1, i - 1])}
                      data-testid={`heat-${l}-${i}`}
                    >
                      <span>{l * i}</span>
                      <span className="count">{ids.length}</span>
                    </button>
                  );
                })}
              </div>
            ))}
            <div />
            {[1, 2, 3, 4, 5].map((i) => (
              <div key={i} className="heat-axis" title={IMPACT_LABELS[i - 1]}>
                {i}
              </div>
            ))}
          </div>
          <p className="faint" style={{ fontSize: 12, marginTop: 8 }}>
            Rows: likelihood (1 rare to 5 almost certain). Columns: impact (1 negligible to 5 severe). Click a
            cell to filter.
          </p>
        </div>
        <div className="span-6">
          <dl className="kv">
            <dt>Above appetite now</dt>
            <dd className={above ? 'accent' : ''}>
              <span className="mono">{above}</span> risk{above === 1 ? '' : 's'} with current residual over{' '}
              {RISK_APPETITE}
            </dd>
            <dt>Drifted from target</dt>
            <dd className={drift ? 'accent' : ''}>
              <span className="mono">{drift}</span> where weak controls hold the rating above target
            </dd>
            <dt>Review overdue</dt>
            <dd className={overdue ? 'accent' : ''}>
              <span className="mono">{overdue}</span> past their review date
            </dd>
            <dt>Treatments</dt>
            <dd>
              {TREATMENTS.map(
                (t) => `${T_LABEL[t]} ${data.risks.filter((r) => r.treatment === t).length}`,
              ).join(', ')}
            </dd>
          </dl>
          <p className="prose" style={{ marginTop: 16, fontSize: 13 }}>
            Bands: 1 to 4 Low, 5 to 9 Moderate, 10 to 16 High, 20 to 25 Critical. Accepting a risk above the
            appetite needs CEO sign-off in the Compliance Committee.
          </p>
        </div>
      </div>

      <Section
        title={cell ? `Risks in cell L${cell[0] + 1} x I${cell[1] + 1}` : 'All risks'}
        meta={`${rows.length} shown`}
      >
        {rows.length === 0 ? (
          <Empty title="No risks sit in this cell." />
        ) : (
          <div className="table-wrap">
            <table className="ledger responsive-records" data-testid="risk-table">
              <thead>
                <tr>
                  <th scope="col">Risk</th>
                  <th scope="col" className="hide-sm">
                    Owner
                  </th>
                  <th scope="col">Inherent</th>
                  <th scope="col" className="hide-sm">
                    Target
                  </th>
                  <th scope="col">Current</th>
                  <th scope="col" className="hide-sm">
                    Treatment
                  </th>
                  <th scope="col" className="hide-sm">
                    Review
                  </th>
                </tr>
              </thead>
              <tbody>
                {rows.map((r) => {
                  const flags = riskFlags(r, evals, today);
                  return (
                    <tr key={r.id} className={focus === r.id ? 'is-selected' : ''}>
                      <td>
                        <button
                          type="button"
                          className="linkish"
                          style={{ textDecoration: 'none', fontWeight: 500 }}
                          onClick={() => open(r.id)}
                        >
                          {r.title}
                        </button>
                        <div className="sub">
                          <span className="mono">{r.id}</span> · {r.category}
                          {flags.drift ? <span className="accent"> · drift from target</span> : null}
                        </div>
                      </td>
                      <td className="hide-sm" data-label="Owner">
                        <Person id={r.ownerId} />
                      </td>
                      <td data-label="Inherent">
                        <RatingCell r={r.inherent} />
                      </td>
                      <td className="hide-sm" data-label="Target">
                        <RatingCell r={r.residual} />
                      </td>
                      <td data-label="Current">
                        <RatingCell r={currentResidual(r, evals)} />
                      </td>
                      <td className="hide-sm" data-label="Treatment">
                        {T_LABEL[r.treatment]}
                      </td>
                      <td
                        data-label="Review"
                        className={`mono nowrap hide-sm${flags.reviewOverdue ? ' accent' : ''}`}
                      >
                        {r.reviewAt}
                        {flags.reviewOverdue ? <div className="sub accent">overdue</div> : null}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </Section>

      <Dialog
        open={!!selected}
        onClose={() => open(null)}
        title={selected?.title ?? ''}
        kicker={selected ? `${selected.id} · ${selected.category}` : ''}
      >
        {selected ? <RiskDetail risk={selected} onEdit={() => setEditing(selected)} /> : null}
      </Dialog>
      <Dialog
        open={!!editing}
        onClose={() => setEditing(null)}
        title={editing === 'new' ? 'New risk' : 'Edit risk'}
        kicker={editing && editing !== 'new' ? editing.id : 'Risk register'}
      >
        {editing ? (
          <RiskForm initial={editing === 'new' ? null : editing} onDone={() => setEditing(null)} />
        ) : null}
      </Dialog>
    </>
  );
}

function RiskDetail({ risk, onEdit }: { risk: Risk; onEdit: () => void }) {
  const { data, evals, session } = useData();
  const eff = controlEffectiveness(risk, evals);
  const cur = currentResidual(risk, evals);
  const comments = data.comments.filter((c) => c.targetType === 'risk' && c.targetId === risk.id);
  const canEdit = can(session, { type: 'risk.edit', risk }).allowed;
  return (
    <>
      <p>{risk.description}</p>
      <dl className="kv">
        <dt>Owner</dt>
        <dd>
          <Person id={risk.ownerId} withTitle />
        </dd>
        <dt>Inherent</dt>
        <dd>
          <RatingCell r={risk.inherent} />{' '}
          <span className="faint">
            L{risk.inherent.likelihood} x I{risk.inherent.impact}
          </span>
        </dd>
        <dt>Target residual</dt>
        <dd>
          <RatingCell r={risk.residual} />{' '}
          <span className="faint">
            L{risk.residual.likelihood} x I{risk.residual.impact}
          </span>
        </dd>
        <dt>Current residual</dt>
        <dd>
          <RatingCell r={cur} />{' '}
          <span className="faint">
            L{cur.likelihood} x I{cur.impact}
            {eff !== null ? `, linked controls ${Math.round(eff * 100)}% effective` : ''}
          </span>
        </dd>
        <dt>Treatment</dt>
        <dd>
          {T_LABEL[risk.treatment]}
          <div className="faint">{risk.treatmentPlan}</div>
        </dd>
        <dt>Next review</dt>
        <dd>{formatDate(risk.reviewAt)}</dd>
      </dl>
      <div>
        <div className="label" style={{ marginBottom: 6 }}>
          Linked controls
        </div>
        {risk.controlIds.length === 0 ? (
          <p className="faint">None.</p>
        ) : (
          <table className="ledger compact">
            <tbody>
              {risk.controlIds.map((cid) => {
                const c = data.controls.find((x) => x.id === cid);
                return c ? (
                  <tr key={cid}>
                    <td className="id" style={{ width: 90 }}>
                      {cid}
                    </td>
                    <td>
                      <Link to={`/controls/${cid}`}>{c.title}</Link>
                    </td>
                    <td className="num">
                      <StatusMark status={evals.get(cid)!.status} />
                    </td>
                  </tr>
                ) : null;
              })}
            </tbody>
          </table>
        )}
      </div>
      {canEdit ? (
        <div>
          <button type="button" className="btn" onClick={onEdit}>
            Edit risk
          </button>
        </div>
      ) : null}
      <div>
        <div className="label" style={{ marginBottom: 6 }}>
          Comments
        </div>
        <Thread comments={comments} />
        <CommentBox targetType="risk" targetId={risk.id} />
      </div>
    </>
  );
}

function RiskForm({ initial, onDone }: { initial: Risk | null; onDone: () => void }) {
  const { data, session, repo, run, today } = useData();
  const [r, setR] = useState<Risk>(
    initial ?? {
      id: 'NEW',
      title: '',
      description: '',
      category: 'Operational resilience',
      ownerId: session.role === 'owner' ? session.personId : 'p-marcus',
      inherent: { likelihood: 3, impact: 3 },
      residual: { likelihood: 2, impact: 2 },
      treatment: 'mitigate',
      treatmentPlan: '',
      reviewAt: addDays(today, 90),
      controlIds: [],
    },
  );
  const issues = validateRisk(r);
  const set = <K extends keyof Risk>(k: K, v: Risk[K]) => setR((x) => ({ ...x, [k]: v }));
  const rating = (which: 'inherent' | 'residual', k: keyof Rating, v: number) =>
    setR((x) => ({ ...x, [which]: { ...x[which], [k]: v } }));

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (await run(() => repo.saveRisk(session, r), initial ? `${r.id} updated.` : 'Risk created.')) onDone();
  }

  const scale = [1, 2, 3, 4, 5];
  return (
    <form className="form-grid" onSubmit={submit}>
      <label className="field full">
        <span>Title</span>
        <input className="input" required value={r.title} onChange={(e) => set('title', e.target.value)} />
      </label>
      <label className="field full">
        <span>Description</span>
        <textarea
          className="textarea"
          value={r.description}
          onChange={(e) => set('description', e.target.value)}
        />
      </label>
      <label className="field">
        <span>Category</span>
        <input className="input" value={r.category} onChange={(e) => set('category', e.target.value)} />
      </label>
      <label className="field">
        <span>Owner</span>
        <select
          className="select"
          value={r.ownerId}
          onChange={(e) => set('ownerId', e.target.value)}
          disabled={session.role !== 'admin'}
        >
          {PEOPLE.filter((p) => p.roles.includes('owner')).map((p) => (
            <option key={p.id} value={p.id}>
              {p.name}
            </option>
          ))}
        </select>
      </label>
      {(['inherent', 'residual'] as const).map((w) => (
        <fieldset key={w} className="field" style={{ border: 0, padding: 0, margin: 0 }}>
          <legend>{w === 'inherent' ? 'Inherent rating' : 'Target residual rating'}</legend>
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8 }}>
            <label className="field">
              <span className="hint">Likelihood</span>
              <select
                className="select"
                value={r[w].likelihood}
                onChange={(e) => rating(w, 'likelihood', Number(e.target.value))}
              >
                {scale.map((n) => (
                  <option key={n} value={n}>
                    {n} {LIKELIHOOD_LABELS[n - 1]}
                  </option>
                ))}
              </select>
            </label>
            <label className="field">
              <span className="hint">Impact</span>
              <select
                className="select"
                value={r[w].impact}
                onChange={(e) => rating(w, 'impact', Number(e.target.value))}
              >
                {scale.map((n) => (
                  <option key={n} value={n}>
                    {n} {IMPACT_LABELS[n - 1]}
                  </option>
                ))}
              </select>
            </label>
          </div>
          <span className="hint">
            Score {score(r[w])} ({BAND_LABEL[band(score(r[w]))]})
          </span>
        </fieldset>
      ))}
      <label className="field">
        <span>Treatment</span>
        <select
          className="select"
          value={r.treatment}
          onChange={(e) => set('treatment', e.target.value as Treatment)}
        >
          {TREATMENTS.map((t) => (
            <option key={t} value={t}>
              {T_LABEL[t]}
            </option>
          ))}
        </select>
      </label>
      <label className="field">
        <span>Next review</span>
        <input
          className="input"
          type="date"
          required
          value={r.reviewAt}
          onChange={(e) => set('reviewAt', e.target.value)}
        />
      </label>
      <label className="field full">
        <span>Treatment plan</span>
        <textarea
          className="textarea"
          value={r.treatmentPlan}
          onChange={(e) => set('treatmentPlan', e.target.value)}
        />
      </label>
      <fieldset className="field full" style={{ border: 0, padding: 0, margin: 0 }}>
        <legend>Linked controls</legend>
        <div className="checks">
          {data.controls
            .filter((c) => c.applicable)
            .map((c) => (
              <label key={c.id}>
                <input
                  type="checkbox"
                  checked={r.controlIds.includes(c.id)}
                  onChange={(e) =>
                    set(
                      'controlIds',
                      e.target.checked ? [...r.controlIds, c.id] : r.controlIds.filter((x) => x !== c.id),
                    )
                  }
                />
                <span className="mono">{c.id}</span> {c.title}
              </label>
            ))}
        </div>
      </fieldset>
      {issues.length ? (
        <ul className="full reasons" aria-live="polite">
          {issues.map((i) => (
            <li key={i.message} className="blocking">
              {i.message}
            </li>
          ))}
        </ul>
      ) : null}
      <div className="form-actions full">
        <button type="button" className="btn" onClick={onDone}>
          Cancel
        </button>
        <button type="submit" className="btn primary" disabled={issues.length > 0}>
          Save risk
        </button>
      </div>
    </form>
  );
}
