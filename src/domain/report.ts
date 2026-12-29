import { FRAMEWORK_META } from './catalog';
import { STATUS_LABEL, statusCounts, type ControlEvaluation } from './status';
import type { FrameworkResult } from './readiness';
import { FRAMEWORK_IDS, type AuditRequest, type Control, type FrameworkId } from './types';

export const MATRIX_HEADER = [
  'Control ID',
  'Control',
  'Owner',
  'Status',
  'Status reasons',
  'Last test',
  'Last result',
  'Next test due',
  'HIPAA',
  'SOC 2',
  'ISO 27001:2022',
  'NIST CSF 2.0',
];

/** Rows for the control matrix export, one per control, citations joined with semicolons. */
export function controlMatrixRows(
  controls: Control[],
  evals: Map<string, ControlEvaluation>,
  ownerName: (id: string) => string,
): string[][] {
  return controls.map((c) => {
    const ev = evals.get(c.id);
    const t = ev?.latestTest;
    return [
      c.id,
      c.title,
      ownerName(c.ownerId),
      ev ? STATUS_LABEL[ev.status] : '',
      ev
        ? ev.reasons
            .filter((r) => r.blocking || r.kind === 'na')
            .map((r) => r.text)
            .join('; ')
        : '',
      t?.testedAt ?? '',
      t ? { pass: 'Pass', exceptions: 'Pass with exceptions', fail: 'Fail' }[t.result] : '',
      ev?.nextTestDue ?? '',
      c.mappings.hipaa.join('; '),
      c.mappings.soc2.join('; '),
      c.mappings.iso27001.join('; '),
      c.mappings.csf.join('; '),
    ];
  });
}

export interface ExecSummary {
  headline: string;
  points: string[];
}

/** Plain-language executive summary, computed from the numbers so it can never drift from them. */
export function executiveSummary(
  frameworks: Record<FrameworkId, FrameworkResult>,
  evals: Map<string, ControlEvaluation>,
  requests: AuditRequest[],
  today: string,
): ExecSummary {
  const counts = statusCounts(evals.values());
  const inScope = counts.implemented + counts.partial + counts.not_implemented;
  const ranked = [...FRAMEWORK_IDS].sort((a, b) => (frameworks[b].score ?? 0) - (frameworks[a].score ?? 0));
  const best = ranked[0]!;
  const worst = ranked[ranked.length - 1]!;
  const failed = [...evals.values()].filter((e) => e.latestTest?.result === 'fail').length;
  const lapsed = [...evals.values()].reduce((s, e) => s + e.evidence.stale + e.evidence.expired, 0);
  const open = requests.filter((r) => r.status !== 'accepted');
  const late = open.filter((r) => r.dueAt < today);
  const pct = inScope ? Math.round((counts.implemented / inScope) * 100) : 0;
  return {
    headline: `${counts.implemented} of ${inScope} in-scope controls (${pct}%) are implemented and operating; ${counts.partial} are partial and ${counts.not_implemented} are not implemented.`,
    points: [
      `Readiness is highest for ${FRAMEWORK_META[best].name} at ${frameworks[best].score}% and lowest for ${FRAMEWORK_META[worst].name} at ${frameworks[worst].score}%.`,
      `${failed} control test${failed === 1 ? '' : 's'} failed in the latest cycle and ${lapsed} evidence item${lapsed === 1 ? ' is' : 's are'} stale or expired.`,
      `${open.length} audit request${open.length === 1 ? ' is' : 's are'} open, ${late.length} past due.`,
      `${frameworks.iso27001.counts.uncovered} ISO 27001 Annex A control${frameworks.iso27001.counts.uncovered === 1 ? ' has' : 's have'} no mapped Cedarline control and ${frameworks.iso27001.counts.na} are excluded in the Statement of Applicability.`,
    ],
  };
}
