import { describe, expect, it } from 'vitest';
import { band, currentResidual, heatmap, riskFlags, score, validateRisk } from './risk';
import type { ControlEvaluation } from './status';
import type { Risk } from './types';

const ev = (id: string, s: number | null): ControlEvaluation => ({
  controlId: id,
  status: s === 1 ? 'implemented' : s === 0.5 ? 'partial' : s === 0 ? 'not_implemented' : 'not_applicable',
  score: s,
  reasons: [],
  evidence: { fresh: 0, due: 0, stale: 0, expired: 0 },
  testCurrent: true,
});

const risk = (over: Partial<Risk> = {}): Risk => ({
  id: 'R-1',
  title: 'Ransomware',
  description: '',
  category: 'Ops',
  ownerId: 'p',
  inherent: { likelihood: 5, impact: 5 },
  residual: { likelihood: 1, impact: 3 },
  treatment: 'mitigate',
  treatmentPlan: 'Backups and EDR',
  reviewAt: '2027-01-30',
  controlIds: ['A', 'B'],
  ...over,
});

describe('risk scoring', () => {
  it('multiplies likelihood by impact and bands the result', () => {
    expect(score({ likelihood: 4, impact: 5 })).toBe(20);
    expect([1, 4, 5, 9, 10, 16, 20, 25].map(band)).toEqual([
      'low',
      'low',
      'moderate',
      'moderate',
      'high',
      'high',
      'critical',
      'critical',
    ]);
  });

  it('reaches the target residual only when all linked controls are implemented', () => {
    const evals = new Map([
      ['A', ev('A', 1)],
      ['B', ev('B', 1)],
    ]);
    expect(currentResidual(risk(), evals)).toEqual({ likelihood: 1, impact: 3 });
  });

  it('slides back toward inherent as control effectiveness drops', () => {
    const half = new Map([
      ['A', ev('A', 1)],
      ['B', ev('B', 0)],
    ]);
    // effectiveness 0.5: likelihood 1 + (5-1)*0.5 = 3, impact 3 + (5-3)*0.5 = 4
    expect(currentResidual(risk(), half)).toEqual({ likelihood: 3, impact: 4 });
    const none = new Map([
      ['A', ev('A', 0)],
      ['B', ev('B', 0)],
    ]);
    expect(currentResidual(risk(), none)).toEqual({ likelihood: 5, impact: 5 });
  });

  it('treats a mitigated risk with no applicable controls as unmitigated, but keeps avoided risks at target', () => {
    const evals = new Map([['A', ev('A', null)]]);
    expect(currentResidual(risk({ controlIds: ['A'] }), evals)).toEqual({ likelihood: 5, impact: 5 });
    expect(currentResidual(risk({ treatment: 'avoid', controlIds: [] }), new Map())).toEqual({
      likelihood: 1,
      impact: 3,
    });
    expect(currentResidual(risk({ treatment: 'transfer', controlIds: [] }), new Map())).toEqual({
      likelihood: 1,
      impact: 3,
    });
  });

  it('flags overdue reviews, appetite breaches and drift from target', () => {
    const weak = new Map([
      ['A', ev('A', 0)],
      ['B', ev('B', 0.5)],
    ]);
    expect(riskFlags(risk({ reviewAt: '2026-12-01' }), weak, '2026-12-30')).toEqual({
      reviewOverdue: true,
      aboveAppetite: true,
      drift: true,
    });
    const strong = new Map([
      ['A', ev('A', 1)],
      ['B', ev('B', 1)],
    ]);
    expect(riskFlags(risk(), strong, '2026-12-30')).toEqual({
      reviewOverdue: false,
      aboveAppetite: false,
      drift: false,
    });
  });

  it('places risks into a 5x5 heat map by the chosen rating', () => {
    const evals = new Map([
      ['A', ev('A', 1)],
      ['B', ev('B', 1)],
    ]);
    const g = heatmap([risk()], 'inherent', evals);
    expect(g[4]![4]).toEqual(['R-1']);
    expect(heatmap([risk()], 'current', evals)[0]![2]).toEqual(['R-1']);
    expect(g.flat(2)).toHaveLength(1);
  });
});

describe('risk validation', () => {
  it('accepts a well-formed risk', () => {
    expect(validateRisk(risk())).toEqual([]);
  });

  it('rejects residual above inherent and out-of-range ratings', () => {
    const issues = validateRisk(
      risk({ inherent: { likelihood: 2, impact: 2 }, residual: { likelihood: 3, impact: 6 } }),
    );
    expect(issues.map((i) => i.field)).toEqual(expect.arrayContaining(['residual']));
    expect(issues.length).toBeGreaterThanOrEqual(2);
  });

  it('requires linked controls to mitigate and a rationale to accept', () => {
    expect(validateRisk(risk({ controlIds: [] })).map((i) => i.field)).toContain('controlIds');
    expect(validateRisk(risk({ treatment: 'accept', treatmentPlan: 'ok' })).map((i) => i.field)).toContain(
      'treatmentPlan',
    );
  });
});
