import type { Control, ControlTest, Evidence } from './types';

export function control(over: Partial<Control> = {}): Control {
  return {
    id: 'CL-T-01',
    domain: 'T',
    title: 'Test control',
    statement: 'A control used in tests.',
    ownerId: 'p-owner',
    testCadenceDays: 365,
    applicable: true,
    mappings: { hipaa: [], soc2: [], iso27001: [], csf: [] },
    ...over,
  };
}

export function evidence(over: Partial<Evidence> = {}): Evidence {
  return {
    id: 'EV-1',
    title: 'Evidence',
    type: 'config',
    controlIds: ['CL-T-01'],
    ownerId: 'p-owner',
    collectedAt: '2026-11-01',
    refreshDays: 90,
    source: 'Test',
    createdAt: '2026-11-01',
    ...over,
  };
}

export function test(over: Partial<ControlTest> = {}): ControlTest {
  return {
    id: 'T-1',
    controlId: 'CL-T-01',
    procedure: 'Inspect',
    sample: '1',
    result: 'pass',
    testerId: 'p-admin',
    testedAt: '2026-11-15',
    ...over,
  };
}
