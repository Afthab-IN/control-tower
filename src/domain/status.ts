import { addDays, daysBetween } from './dates';
import type { Control, ControlStatus, ControlTest, Evidence } from './types';

/** Days before the refresh date when evidence is flagged as due soon. */
export const DUE_SOON_DAYS = 14;
/** Grace period after the refresh date before evidence without an explicit expiry is treated as expired. */
export const GRACE_DAYS = 30;

export type Freshness = 'fresh' | 'due' | 'stale' | 'expired';

export function refreshDate(e: Evidence): string {
  return addDays(e.collectedAt, e.refreshDays);
}

export function expiryDate(e: Evidence): string {
  return e.expiresAt ?? addDays(refreshDate(e), GRACE_DAYS);
}

/**
 * Freshness of one evidence item on a given day.
 * fresh: before the due-soon window. due: inside the window, still valid.
 * stale: past its refresh date but not yet expired. expired: on or after its expiry date.
 */
export function freshness(e: Evidence, today: string): Freshness {
  if (daysBetween(expiryDate(e), today) >= 0) return 'expired';
  const toRefresh = daysBetween(today, refreshDate(e));
  if (toRefresh < 0) return 'stale';
  if (toRefresh <= DUE_SOON_DAYS) return 'due';
  return 'fresh';
}

export const STATUS_SCORE: Record<Exclude<ControlStatus, 'not_applicable'>, number> = {
  implemented: 1,
  partial: 0.5,
  not_implemented: 0,
};

export const STATUS_LABEL: Record<ControlStatus, string> = {
  implemented: 'Implemented',
  partial: 'Partial',
  not_implemented: 'Not implemented',
  not_applicable: 'Not applicable',
};

export type ReasonKind =
  | 'na'
  | 'no_evidence'
  | 'all_expired'
  | 'expired'
  | 'stale'
  | 'due'
  | 'no_test'
  | 'test_overdue'
  | 'test_failed'
  | 'test_exceptions';

export interface Reason {
  kind: ReasonKind;
  /** Plain English explanation shown in the UI and the report. */
  text: string;
  /** True when the reason pulls the status below Implemented. */
  blocking: boolean;
  ref?: string;
}

export interface ControlEvaluation {
  controlId: string;
  status: ControlStatus;
  /** 1, 0.5 or 0. Null when not applicable. */
  score: number | null;
  reasons: Reason[];
  evidence: Record<Freshness, number>;
  latestTest?: ControlTest;
  testCurrent: boolean;
  nextTestDue?: string;
  nextEvidenceDue?: string;
}

export function latestTest(tests: ControlTest[]): ControlTest | undefined {
  let best: ControlTest | undefined;
  for (const t of tests) {
    if (!best || t.testedAt > best.testedAt || (t.testedAt === best.testedAt && t.id > best.id)) best = t;
  }
  return best;
}

/**
 * Computes a control's status from its evidence and test history.
 *
 * Implemented: every linked evidence item is valid (fresh or due soon) AND the most recent test is
 * within the control's test cadence AND passed without exceptions.
 * Not implemented: no evidence linked, or every linked item has expired.
 * Partial: anything in between (stale or expired items, missing or overdue test, failed test,
 * test with exceptions).
 */
export function evaluateControl(
  control: Control,
  evidence: Evidence[],
  tests: ControlTest[],
  today: string,
): ControlEvaluation {
  const counts: Record<Freshness, number> = { fresh: 0, due: 0, stale: 0, expired: 0 };
  if (!control.applicable) {
    return {
      controlId: control.id,
      status: 'not_applicable',
      score: null,
      reasons: [{ kind: 'na', text: control.naJustification ?? 'Marked not applicable.', blocking: false }],
      evidence: counts,
      testCurrent: false,
    };
  }

  const reasons: Reason[] = [];
  let nextEvidenceDue: string | undefined;
  for (const e of evidence) {
    const f = freshness(e, today);
    counts[f] += 1;
    const due = refreshDate(e);
    if (f === 'expired') {
      reasons.push({
        kind: 'expired',
        text: `${e.id} expired on ${expiryDate(e)}`,
        blocking: true,
        ref: e.id,
      });
    } else if (f === 'stale') {
      reasons.push({
        kind: 'stale',
        text: `${e.id} was due for refresh on ${due}`,
        blocking: true,
        ref: e.id,
      });
    } else {
      if (f === 'due')
        reasons.push({
          kind: 'due',
          text: `${e.id} is due for refresh on ${due}`,
          blocking: false,
          ref: e.id,
        });
      if (!nextEvidenceDue || due < nextEvidenceDue) nextEvidenceDue = due;
    }
  }

  const latest = latestTest(tests);
  const nextTestDue = latest ? addDays(latest.testedAt, control.testCadenceDays) : undefined;
  const testCurrent = !!latest && !!nextTestDue && daysBetween(today, nextTestDue) >= 0;

  if (!latest) {
    reasons.push({ kind: 'no_test', text: 'No operating effectiveness test recorded', blocking: true });
  } else if (!testCurrent) {
    reasons.push({
      kind: 'test_overdue',
      text: `Re-test was due on ${nextTestDue} (last tested ${latest.testedAt})`,
      blocking: true,
      ref: latest.id,
    });
  }
  if (latest && latest.result === 'fail') {
    reasons.push({
      kind: 'test_failed',
      text: `Test ${latest.id} failed${latest.exceptions ? `: ${latest.exceptions}` : ''}`,
      blocking: true,
      ref: latest.id,
    });
  } else if (latest && latest.result === 'exceptions') {
    reasons.push({
      kind: 'test_exceptions',
      text: `Test ${latest.id} passed with exceptions${latest.exceptions ? `: ${latest.exceptions}` : ''}`,
      blocking: true,
      ref: latest.id,
    });
  }

  let status: ControlStatus;
  if (evidence.length === 0) {
    reasons.unshift({ kind: 'no_evidence', text: 'No evidence linked to this control', blocking: true });
    status = 'not_implemented';
  } else if (counts.expired === evidence.length) {
    reasons.unshift({ kind: 'all_expired', text: 'Every linked evidence item has expired', blocking: true });
    status = 'not_implemented';
  } else if (reasons.some((r) => r.blocking)) {
    status = 'partial';
  } else {
    status = 'implemented';
  }

  return {
    controlId: control.id,
    status,
    score: STATUS_SCORE[status],
    reasons,
    evidence: counts,
    latestTest: latest,
    testCurrent,
    nextTestDue,
    nextEvidenceDue,
  };
}

export interface EvaluationInput {
  controls: Control[];
  evidence: Evidence[];
  tests: ControlTest[];
  today: string;
}

/** Evaluates every control. Evidence linked to several controls counts for each of them. */
export function evaluateAll({
  controls,
  evidence,
  tests,
  today,
}: EvaluationInput): Map<string, ControlEvaluation> {
  const evByControl = new Map<string, Evidence[]>();
  for (const e of evidence) {
    for (const cid of e.controlIds) {
      const list = evByControl.get(cid) ?? [];
      list.push(e);
      evByControl.set(cid, list);
    }
  }
  const testsByControl = new Map<string, ControlTest[]>();
  for (const t of tests) {
    const list = testsByControl.get(t.controlId) ?? [];
    list.push(t);
    testsByControl.set(t.controlId, list);
  }
  const out = new Map<string, ControlEvaluation>();
  for (const c of controls) {
    out.set(c.id, evaluateControl(c, evByControl.get(c.id) ?? [], testsByControl.get(c.id) ?? [], today));
  }
  return out;
}

export function statusCounts(evals: Iterable<ControlEvaluation>): Record<ControlStatus, number> {
  const out: Record<ControlStatus, number> = {
    implemented: 0,
    partial: 0,
    not_implemented: 0,
    not_applicable: 0,
  };
  for (const e of evals) out[e.status] += 1;
  return out;
}
