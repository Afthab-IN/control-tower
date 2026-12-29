import type { Snapshot } from '../app/store';
import { person } from '../data/people';
import { toCsv } from '../domain/csv';
import { controlMatrixRows, MATRIX_HEADER } from '../domain/report';
import type { ControlEvaluation } from '../domain/status';
import { downloadBlob } from '../ui/components';

export function exportControlMatrix(data: Snapshot, evals: Map<string, ControlEvaluation>, today: string) {
  const csv = toCsv([MATRIX_HEADER, ...controlMatrixRows(data.controls, evals, (id) => person(id).name)]);
  downloadBlob(
    new Blob(['\uFEFF', csv], { type: 'text/csv;charset=utf-8' }),
    `cedarline-control-matrix-${today}.csv`,
  );
}
