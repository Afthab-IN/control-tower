import { CATALOG, groupsOf } from './catalog';
import type { ControlEvaluation } from './status';
import type { AddressableDecision, Control, FrameworkId, Requirement } from './types';

export type RequirementState = 'met' | 'partial' | 'unmet' | 'uncovered' | 'documented' | 'na';

export interface RequirementResult {
  requirement: Requirement;
  state: RequirementState;
  /** 0..1, null when excluded from scoring. */
  score: number | null;
  controlIds: string[];
  note?: string;
}

export interface GroupResult {
  group: string;
  score: number | null;
  total: number;
  met: number;
}

export interface FrameworkResult {
  framework: FrameworkId;
  /** 0..100 rounded, null if nothing is in scope. */
  score: number | null;
  inScope: number;
  counts: Record<RequirementState, number>;
  requirements: RequirementResult[];
  groups: GroupResult[];
}

/** Map of "framework:citation" to the controls that claim it. */
export function buildRequirementIndex(controls: Control[]): Map<string, string[]> {
  const idx = new Map<string, string[]>();
  const add = (fw: FrameworkId, id: string, cid: string) => {
    const key = `${fw}:${id}`;
    const list = idx.get(key) ?? [];
    if (!list.includes(cid)) list.push(cid);
    idx.set(key, list);
  };
  for (const c of controls) {
    c.mappings.hipaa.forEach((r) => add('hipaa', r, c.id));
    c.mappings.soc2.forEach((r) => add('soc2', r, c.id));
    c.mappings.iso27001.forEach((r) => add('iso27001', r, c.id));
    c.mappings.csf.forEach((r) => add('csf', r, c.id));
  }
  return idx;
}

/**
 * A HIPAA addressable decision only counts for addressable specifications. Required specifications
 * cannot be satisfied by documenting an alternative (45 CFR 164.306(d)(2)).
 */
export function decisionApplies(req: Requirement, decision: AddressableDecision | undefined): boolean {
  return (
    !!decision && req.framework === 'hipaa' && req.hipaa === 'A' && decision.rationale.trim().length >= 20
  );
}

/**
 * Scores one requirement.
 * - Out of scope (catalog exclusion) or every mapped control not applicable: excluded.
 * - No applicable control mapped: uncovered (scores 0) unless a valid HIPAA addressable decision exists.
 * - Otherwise: mean of the mapped controls' scores. 1 is met, 0 is unmet, anything between is partial.
 */
export function evaluateRequirement(
  req: Requirement,
  controlIds: string[],
  evals: Map<string, ControlEvaluation>,
  decision?: AddressableDecision,
): RequirementResult {
  if (req.notApplicable)
    return { requirement: req, state: 'na', score: null, controlIds, note: req.notApplicable };
  const scored = controlIds
    .map((id) => evals.get(id))
    .filter((e): e is ControlEvaluation => !!e && e.score !== null);
  if (scored.length === 0) {
    if (controlIds.length > 0 && controlIds.every((id) => evals.get(id)?.status === 'not_applicable')) {
      return {
        requirement: req,
        state: 'na',
        score: null,
        controlIds,
        note: 'All mapped controls are not applicable.',
      };
    }
    if (decisionApplies(req, decision)) {
      return {
        requirement: req,
        state: 'documented',
        score: 1,
        controlIds,
        note: decision?.rationale,
      };
    }
    return { requirement: req, state: 'uncovered', score: 0, controlIds };
  }
  const score = scored.reduce((s, e) => s + (e.score ?? 0), 0) / scored.length;
  const state: RequirementState = score >= 1 ? 'met' : score <= 0 ? 'unmet' : 'partial';
  return { requirement: req, state, score, controlIds };
}

export function evaluateFramework(
  framework: FrameworkId,
  controls: Control[],
  evals: Map<string, ControlEvaluation>,
  decisions: AddressableDecision[] = [],
  requirements: Requirement[] = CATALOG[framework],
): FrameworkResult {
  const index = buildRequirementIndex(controls);
  const decisionMap = new Map(decisions.map((d) => [d.citation, d]));
  const results = requirements.map((req) =>
    evaluateRequirement(
      req,
      index.get(`${framework}:${req.id}`) ?? [],
      evals,
      framework === 'hipaa' ? decisionMap.get(req.id) : undefined,
    ),
  );
  const counts: Record<RequirementState, number> = {
    met: 0,
    partial: 0,
    unmet: 0,
    uncovered: 0,
    documented: 0,
    na: 0,
  };
  results.forEach((r) => (counts[r.state] += 1));
  const scored = results.filter((r) => r.score !== null);
  const score = scored.length
    ? Math.round((scored.reduce((s, r) => s + (r.score ?? 0), 0) / scored.length) * 100)
    : null;

  const groupNames =
    requirements === CATALOG[framework]
      ? groupsOf(framework)
      : [...new Set(requirements.map((r) => r.group))];
  const groups: GroupResult[] = groupNames.map((group) => {
    const inGroup = scored.filter((r) => r.requirement.group === group);
    return {
      group,
      total: inGroup.length,
      met: inGroup.filter((r) => r.state === 'met' || r.state === 'documented').length,
      score: inGroup.length
        ? Math.round((inGroup.reduce((s, r) => s + (r.score ?? 0), 0) / inGroup.length) * 100)
        : null,
    };
  });

  return { framework, score, inScope: scored.length, counts, requirements: results, groups };
}

/** How many framework requirements each control helps satisfy, across all frameworks. */
export function leverage(control: Control): number {
  const m = control.mappings;
  return m.hipaa.length + m.soc2.length + m.iso27001.length + m.csf.length;
}
