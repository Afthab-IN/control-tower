import { daysBetween } from './dates';
import type { ControlEvaluation } from './status';
import type { Rating, Risk } from './types';

export type Band = 'low' | 'moderate' | 'high' | 'critical';

export const BAND_LABEL: Record<Band, string> = {
  low: 'Low',
  moderate: 'Moderate',
  high: 'High',
  critical: 'Critical',
};

/** Highest residual score leadership will accept without CEO sign-off. */
export const RISK_APPETITE = 9;

export const LIKELIHOOD_LABELS = ['Rare', 'Unlikely', 'Possible', 'Likely', 'Almost certain'];
export const IMPACT_LABELS = ['Negligible', 'Minor', 'Moderate', 'Major', 'Severe'];

function clampRating(n: number): number {
  return Math.min(5, Math.max(1, Math.round(n)));
}

export function score(r: Rating): number {
  return clampRating(r.likelihood) * clampRating(r.impact);
}

/** 1 to 4 Low, 5 to 9 Moderate, 10 to 16 High, 20 to 25 Critical (17 to 19 cannot occur on a 5x5 grid). */
export function band(s: number): Band {
  if (s >= 17) return 'critical';
  if (s >= 10) return 'high';
  if (s >= 5) return 'moderate';
  return 'low';
}

/**
 * Average effectiveness (0..1) of the applicable controls linked to a risk.
 * Returns null when no applicable control is linked.
 */
export function controlEffectiveness(risk: Risk, evals: Map<string, ControlEvaluation>): number | null {
  const scores = risk.controlIds
    .map((id) => evals.get(id)?.score)
    .filter((s): s is number => typeof s === 'number');
  if (scores.length === 0) return null;
  return scores.reduce((a, b) => a + b, 0) / scores.length;
}

/**
 * The residual rating that actually holds today. The target residual assumes linked controls work;
 * when they are partial or missing, the rating slides back toward inherent in proportion.
 * Avoided risks keep their target (the activity has stopped). A mitigated risk with no linked
 * controls is treated as having no mitigation at all.
 */
export function currentResidual(risk: Risk, evals: Map<string, ControlEvaluation>): Rating {
  if (risk.treatment === 'avoid') return { ...risk.residual };
  const eff = controlEffectiveness(risk, evals);
  const e = eff ?? (risk.treatment === 'mitigate' ? 0 : 1);
  const slide = (target: number, inherent: number) => clampRating(target + (inherent - target) * (1 - e));
  return {
    likelihood: slide(risk.residual.likelihood, risk.inherent.likelihood),
    impact: slide(risk.residual.impact, risk.inherent.impact),
  };
}

export interface RiskIssue {
  field: string;
  message: string;
}

/** Validation rules applied before a risk is saved. */
export function validateRisk(risk: Risk): RiskIssue[] {
  const issues: RiskIssue[] = [];
  const inRange = (n: number) => Number.isInteger(n) && n >= 1 && n <= 5;
  for (const [k, r] of [
    ['inherent', risk.inherent],
    ['residual', risk.residual],
  ] as const) {
    if (!inRange(r.likelihood) || !inRange(r.impact))
      issues.push({ field: k, message: 'Likelihood and impact must be whole numbers from 1 to 5.' });
  }
  if (risk.residual.likelihood > risk.inherent.likelihood || risk.residual.impact > risk.inherent.impact)
    issues.push({ field: 'residual', message: 'Target residual cannot be higher than inherent risk.' });
  if (!risk.title.trim()) issues.push({ field: 'title', message: 'Title is required.' });
  if (!risk.ownerId) issues.push({ field: 'ownerId', message: 'Every risk needs an owner.' });
  if (!/^\d{4}-\d{2}-\d{2}$/.test(risk.reviewAt))
    issues.push({ field: 'reviewAt', message: 'Review date is required.' });
  if (risk.treatment === 'mitigate' && risk.controlIds.length === 0)
    issues.push({ field: 'controlIds', message: 'A mitigated risk must link at least one control.' });
  if (risk.treatment !== 'mitigate' && risk.treatmentPlan.trim().length < 10)
    issues.push({ field: 'treatmentPlan', message: 'Explain the accept, transfer or avoid decision.' });
  return issues;
}

export interface RiskFlags {
  reviewOverdue: boolean;
  aboveAppetite: boolean;
  drift: boolean;
}

/** Signals shown next to a risk: overdue review, current residual above appetite, and drift from target. */
export function riskFlags(risk: Risk, evals: Map<string, ControlEvaluation>, today: string): RiskFlags {
  const cur = score(currentResidual(risk, evals));
  return {
    reviewOverdue: daysBetween(risk.reviewAt, today) > 0,
    aboveAppetite: cur > RISK_APPETITE,
    drift: cur > score(risk.residual),
  };
}

export type HeatMode = 'inherent' | 'current' | 'target';

/** A 5x5 grid indexed [likelihood-1][impact-1] holding risk ids. */
export function heatmap(risks: Risk[], mode: HeatMode, evals: Map<string, ControlEvaluation>): string[][][] {
  const grid: string[][][] = Array.from({ length: 5 }, () => Array.from({ length: 5 }, () => []));
  for (const r of risks) {
    const rating =
      mode === 'inherent' ? r.inherent : mode === 'target' ? r.residual : currentResidual(r, evals);
    grid[clampRating(rating.likelihood) - 1]![clampRating(rating.impact) - 1]!.push(r.id);
  }
  return grid;
}
