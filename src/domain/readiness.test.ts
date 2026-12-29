import { describe, expect, it } from 'vitest';
import { findRequirement } from './catalog';
import {
  buildRequirementIndex,
  decisionApplies,
  evaluateFramework,
  evaluateRequirement,
  leverage,
} from './readiness';
import type { ControlEvaluation } from './status';
import type { AddressableDecision, Requirement } from './types';
import { control } from './fixtures.test-helpers';

function ev(id: string, status: ControlEvaluation['status']): ControlEvaluation {
  const score =
    status === 'implemented' ? 1 : status === 'partial' ? 0.5 : status === 'not_implemented' ? 0 : null;
  return {
    controlId: id,
    status,
    score,
    reasons: [],
    evidence: { fresh: 0, due: 0, stale: 0, expired: 0 },
    testCurrent: true,
  };
}

const req = (over: Partial<Requirement> = {}): Requirement => ({
  id: 'X.1',
  framework: 'soc2',
  title: 'Req',
  group: 'G1',
  ...over,
});

const decision: AddressableDecision = {
  citation: '164.312(c)(2)',
  approach: 'alternative',
  rationale: 'Vendor-hosted EHR provides integrity checks under the BAA.',
  decidedById: 'p',
  decidedAt: '2026-01-01',
};

describe('requirement scoring', () => {
  it('averages the scores of all mapped controls', () => {
    const evals = new Map([
      ['A', ev('A', 'implemented')],
      ['B', ev('B', 'partial')],
      ['C', ev('C', 'not_implemented')],
    ]);
    const r = evaluateRequirement(req(), ['A', 'B', 'C'], evals);
    expect(r.score).toBeCloseTo(0.5);
    expect(r.state).toBe('partial');
  });

  it('is met only when every mapped control is implemented', () => {
    const evals = new Map([
      ['A', ev('A', 'implemented')],
      ['B', ev('B', 'implemented')],
    ]);
    expect(evaluateRequirement(req(), ['A', 'B'], evals).state).toBe('met');
  });

  it('ignores not-applicable controls in the average', () => {
    const evals = new Map([
      ['A', ev('A', 'implemented')],
      ['N', ev('N', 'not_applicable')],
    ]);
    expect(evaluateRequirement(req(), ['A', 'N'], evals).state).toBe('met');
  });

  it('is uncovered (score 0) when no control maps to it', () => {
    const r = evaluateRequirement(req(), [], new Map());
    expect(r.state).toBe('uncovered');
    expect(r.score).toBe(0);
  });

  it('is excluded when the catalog scopes it out', () => {
    const r = evaluateRequirement(req({ notApplicable: 'SoA exclusion' }), [], new Map());
    expect(r.state).toBe('na');
    expect(r.score).toBeNull();
  });

  it('accepts a documented alternative only for HIPAA addressable specifications', () => {
    const addressable = findRequirement('hipaa', '164.312(c)(2)')!;
    const required = findRequirement('hipaa', '164.312(b)')!;
    expect(decisionApplies(addressable, decision)).toBe(true);
    expect(decisionApplies(required, { ...decision, citation: '164.312(b)' })).toBe(false);
    expect(evaluateRequirement(addressable, [], new Map(), decision).state).toBe('documented');
    expect(evaluateRequirement(required, [], new Map(), decision).state).toBe('uncovered');
  });

  it('rejects a decision without a meaningful rationale', () => {
    const addressable = findRequirement('hipaa', '164.312(c)(2)')!;
    expect(decisionApplies(addressable, { ...decision, rationale: 'n/a' })).toBe(false);
  });
});

describe('framework readiness', () => {
  const reqs: Requirement[] = [
    req({ id: 'R1', group: 'G1' }),
    req({ id: 'R2', group: 'G1' }),
    req({ id: 'R3', group: 'G2' }),
    req({ id: 'R4', group: 'G2', notApplicable: 'out' }),
  ];
  const controls = [
    control({ id: 'A', mappings: { hipaa: [], soc2: ['R1', 'R2'], iso27001: [], csf: [] } }),
    control({ id: 'B', mappings: { hipaa: [], soc2: ['R2'], iso27001: [], csf: [] } }),
  ];

  it('computes the score from in-scope requirements, counting uncovered ones as zero', () => {
    const evals = new Map([
      ['A', ev('A', 'implemented')],
      ['B', ev('B', 'not_implemented')],
    ]);
    const r = evaluateFramework('soc2', controls, evals, [], reqs);
    // R1 = 1, R2 = 0.5, R3 uncovered = 0, R4 excluded => 1.5 / 3 = 50
    expect(r.score).toBe(50);
    expect(r.inScope).toBe(3);
    expect(r.counts).toMatchObject({ met: 1, partial: 1, uncovered: 1, na: 1 });
    expect(r.groups.find((g) => g.group === 'G1')).toMatchObject({ score: 75, met: 1, total: 2 });
    expect(r.groups.find((g) => g.group === 'G2')).toMatchObject({ score: 0, total: 1 });
  });

  it('rises when a control moves to implemented (computed, not stored)', () => {
    const before = evaluateFramework(
      'soc2',
      controls,
      new Map([
        ['A', ev('A', 'partial')],
        ['B', ev('B', 'partial')],
      ]),
      [],
      reqs,
    );
    const after = evaluateFramework(
      'soc2',
      controls,
      new Map([
        ['A', ev('A', 'implemented')],
        ['B', ev('B', 'implemented')],
      ]),
      [],
      reqs,
    );
    expect(after.score!).toBeGreaterThan(before.score!);
  });

  it('indexes controls by requirement and counts leverage across frameworks', () => {
    const c = control({
      id: 'Z',
      mappings: { hipaa: ['164.312(b)'], soc2: ['CC7.2'], iso27001: ['A.8.15'], csf: ['DE.CM'] },
    });
    expect(buildRequirementIndex([c]).get('iso27001:A.8.15')).toEqual(['Z']);
    expect(leverage(c)).toBe(4);
  });
});
