import { describe, expect, it } from 'vitest';
import { actionFor, computeGaps, effortFor } from './gaps';
import { evaluateControl } from './status';
import { control, evidence, test } from './fixtures.test-helpers';
import type { Risk } from './types';

const TODAY = '2026-12-30';
const fresh = (id = 'E') => evidence({ id, collectedAt: '2026-12-01' });
const stale = (id = 'S') => evidence({ id, collectedAt: '2026-09-20' });

describe('gap effort and action', () => {
  it('rates refresh-only work as small', () => {
    const e = evaluateControl(control(), [stale()], [test()], TODAY);
    expect(effortFor(e)).toBe(1);
    expect(actionFor(e)).toBe('Refresh 1 evidence item');
  });

  it('rates a failed test as medium', () => {
    const e = evaluateControl(control(), [fresh()], [test({ result: 'fail' })], TODAY);
    expect(effortFor(e)).toBe(2);
    expect(actionFor(e)).toContain('Remediate failed test');
  });

  it('rates a control with no evidence as large', () => {
    const e = evaluateControl(control(), [], [], TODAY);
    expect(effortFor(e)).toBe(3);
    expect(actionFor(e)).toBe('Collect first evidence; Run first test');
  });
});

describe('prioritised gap list', () => {
  const highRisk: Risk = {
    id: 'R-1',
    title: 'r',
    description: '',
    category: '',
    ownerId: 'p',
    inherent: { likelihood: 5, impact: 5 },
    residual: { likelihood: 1, impact: 1 },
    treatment: 'mitigate',
    treatmentPlan: '',
    reviewAt: '2027-01-01',
    controlIds: ['HI'],
  };

  it('ranks a quick fix on a high-risk control above a large fix on an unlinked control', () => {
    const controls = [
      control({ id: 'HI', mappings: { hipaa: [], soc2: ['CC6.1'], iso27001: [], csf: [] } }),
      control({ id: 'LO', mappings: { hipaa: [], soc2: ['CC6.1'], iso27001: [], csf: [] } }),
      control({ id: 'OK' }),
    ];
    const evals = new Map([
      ['HI', evaluateControl(controls[0]!, [stale()], [test()], TODAY)],
      ['LO', evaluateControl(controls[1]!, [], [], TODAY)],
      ['OK', evaluateControl(controls[2]!, [fresh()], [test()], TODAY)],
    ]);
    const gaps = computeGaps(controls, evals, [highRisk]);
    expect(gaps.map((g) => g.controlId)).toEqual(['HI', 'LO']);
    expect(gaps[0]!.riskIds).toEqual(['R-1']);
    expect(gaps[0]!.exposure).toBeGreaterThan(gaps[1]!.exposure);
  });

  it('filters to controls mapped to the chosen framework', () => {
    const controls = [
      control({ id: 'A', mappings: { hipaa: ['164.312(b)'], soc2: [], iso27001: [], csf: [] } }),
      control({ id: 'B', mappings: { hipaa: [], soc2: ['CC7.2'], iso27001: [], csf: [] } }),
    ];
    const evals = new Map(controls.map((c) => [c.id, evaluateControl(c, [], [], TODAY)]));
    expect(computeGaps(controls, evals, [], 'hipaa').map((g) => g.controlId)).toEqual(['A']);
  });
});
