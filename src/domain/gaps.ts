import { leverage } from './readiness';
import { currentResidual, score } from './risk';
import type { ControlEvaluation, ReasonKind } from './status';
import type { Control, FrameworkId, Risk } from './types';

export type Effort = 1 | 2 | 3;
export const EFFORT_LABEL: Record<Effort, string> = { 1: 'Small', 2: 'Medium', 3: 'Large' };

export interface Gap {
  controlId: string;
  status: ControlEvaluation['status'];
  effort: Effort;
  /** Highest current residual risk score (1..25) among linked risks; a baseline of 4 when none. */
  exposure: number;
  /** Number of framework requirements the control supports. */
  breadth: number;
  priority: number;
  action: string;
  riskIds: string[];
}

const BASELINE_EXPOSURE = 4;

/**
 * Effort is driven by the hardest thing left to do.
 * Large: the control has no usable evidence (design or rebuild work).
 * Medium: a test failed, found exceptions, or has never been run.
 * Small: only refresh work (stale or expired items, overdue re-test of a working control).
 */
export function effortFor(evaluation: ControlEvaluation): Effort {
  const kinds = new Set<ReasonKind>(evaluation.reasons.filter((r) => r.blocking).map((r) => r.kind));
  if (kinds.has('no_evidence') || kinds.has('all_expired')) return 3;
  if (kinds.has('test_failed') || kinds.has('test_exceptions') || kinds.has('no_test')) return 2;
  return 1;
}

export function actionFor(evaluation: ControlEvaluation): string {
  const kinds = evaluation.reasons.filter((r) => r.blocking).map((r) => r.kind);
  const n = (k: ReasonKind) => kinds.filter((x) => x === k).length;
  const parts: string[] = [];
  if (n('no_evidence')) parts.push('Collect first evidence');
  if (n('all_expired')) parts.push('Re-collect all evidence');
  else {
    const refresh = n('expired') + n('stale');
    if (refresh) parts.push(`Refresh ${refresh} evidence item${refresh > 1 ? 's' : ''}`);
  }
  if (n('test_failed')) parts.push('Remediate failed test and re-test');
  if (n('test_exceptions')) parts.push('Close test exceptions');
  if (n('no_test')) parts.push('Run first test');
  if (n('test_overdue') && !n('no_test')) parts.push('Re-test');
  return parts.join('; ') || 'Review';
}

/**
 * Prioritised gap list. Priority = exposure x (1 + breadth / 10) / effort, so a quick fix on a
 * high-risk, widely mapped control floats to the top.
 */
export function computeGaps(
  controls: Control[],
  evals: Map<string, ControlEvaluation>,
  risks: Risk[],
  framework?: FrameworkId,
): Gap[] {
  const risksByControl = new Map<string, Risk[]>();
  for (const r of risks)
    for (const cid of r.controlIds) risksByControl.set(cid, [...(risksByControl.get(cid) ?? []), r]);

  const gaps: Gap[] = [];
  for (const c of controls) {
    const ev = evals.get(c.id);
    if (!ev || ev.status === 'implemented' || ev.status === 'not_applicable') continue;
    if (framework && c.mappings[framework].length === 0) continue;
    const linked = risksByControl.get(c.id) ?? [];
    const exposure = linked.length
      ? Math.max(...linked.map((r) => score(currentResidual(r, evals))))
      : BASELINE_EXPOSURE;
    const breadth = framework ? c.mappings[framework].length : leverage(c);
    const effort = effortFor(ev);
    const priority = Math.round(((exposure * (1 + breadth / 10)) / effort) * 10) / 10;
    gaps.push({
      controlId: c.id,
      status: ev.status,
      effort,
      exposure,
      breadth,
      priority,
      action: actionFor(ev),
      riskIds: linked.map((r) => r.id),
    });
  }
  return gaps.sort((a, b) => b.priority - a.priority || a.controlId.localeCompare(b.controlId));
}
