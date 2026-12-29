import { describe, expect, it } from 'vitest';
import { evaluateAll, evaluateControl, expiryDate, freshness, latestTest, refreshDate } from './status';
import { control, evidence, test } from './fixtures.test-helpers';

const TODAY = '2026-12-30';

describe('evidence freshness', () => {
  it('computes refresh and default expiry (refresh + 30 day grace)', () => {
    const e = evidence({ collectedAt: '2026-10-01', refreshDays: 90 });
    expect(refreshDate(e)).toBe('2026-12-30');
    expect(expiryDate(e)).toBe('2027-01-29');
  });

  it('honours an explicit expiry date', () => {
    expect(expiryDate(evidence({ expiresAt: '2027-03-01' }))).toBe('2027-03-01');
  });

  it('classifies fresh, due soon, stale and expired at the boundaries', () => {
    // refresh on 2027-01-14 is exactly 15 days away: still fresh
    expect(freshness(evidence({ collectedAt: '2026-10-16', refreshDays: 90 }), TODAY)).toBe('fresh');
    // refresh 14 days away: inside the due-soon window
    expect(freshness(evidence({ collectedAt: '2026-10-15', refreshDays: 90 }), TODAY)).toBe('due');
    // refresh is today: due, not stale
    expect(freshness(evidence({ collectedAt: '2026-10-01', refreshDays: 90 }), TODAY)).toBe('due');
    // refresh was yesterday: stale
    expect(freshness(evidence({ collectedAt: '2026-09-30', refreshDays: 90 }), TODAY)).toBe('stale');
    // expiry is today: expired
    expect(freshness(evidence({ collectedAt: '2026-08-31', refreshDays: 91 }), TODAY)).toBe('expired');
  });

  it('treats an explicit expiry before the refresh date as expired', () => {
    expect(freshness(evidence({ collectedAt: '2026-12-01', expiresAt: '2026-12-29' }), TODAY)).toBe(
      'expired',
    );
  });
});

describe('control status', () => {
  const fresh = evidence({ collectedAt: '2026-12-01' });

  it('is Implemented with fresh evidence and a current passing test', () => {
    const r = evaluateControl(control(), [fresh], [test()], TODAY);
    expect(r.status).toBe('implemented');
    expect(r.score).toBe(1);
    expect(r.reasons.filter((x) => x.blocking)).toHaveLength(0);
  });

  it('stays Implemented when evidence is only due soon, with a non-blocking note', () => {
    const r = evaluateControl(control(), [evidence({ collectedAt: '2026-10-10' })], [test()], TODAY);
    expect(r.status).toBe('implemented');
    expect(r.reasons.map((x) => x.kind)).toContain('due');
  });

  it('drops to Partial when any evidence is stale', () => {
    const stale = evidence({ id: 'EV-2', collectedAt: '2026-09-20' });
    const r = evaluateControl(control(), [fresh, stale], [test()], TODAY);
    expect(r.status).toBe('partial');
    expect(r.evidence.stale).toBe(1);
    expect(r.reasons.find((x) => x.kind === 'stale')?.ref).toBe('EV-2');
  });

  it('drops to Partial when one of several items expired', () => {
    const expired = evidence({ id: 'EV-3', collectedAt: '2026-01-01' });
    expect(evaluateControl(control(), [fresh, expired], [test()], TODAY).status).toBe('partial');
  });

  it('is Not implemented when every item has expired, even with a passing test', () => {
    const r = evaluateControl(control(), [evidence({ collectedAt: '2026-01-01' })], [test()], TODAY);
    expect(r.status).toBe('not_implemented');
    expect(r.reasons[0]?.kind).toBe('all_expired');
  });

  it('is Not implemented with no evidence', () => {
    const r = evaluateControl(control(), [], [test()], TODAY);
    expect(r.status).toBe('not_implemented');
    expect(r.score).toBe(0);
  });

  it('is Partial without any test', () => {
    const r = evaluateControl(control(), [fresh], [], TODAY);
    expect(r.status).toBe('partial');
    expect(r.reasons.map((x) => x.kind)).toContain('no_test');
  });

  it('uses the most recent test, not the first one', () => {
    const r = evaluateControl(
      control(),
      [fresh],
      [
        test({ id: 'T-2', testedAt: '2026-12-01', result: 'fail' }),
        test({ id: 'T-1', testedAt: '2026-06-01' }),
      ],
      TODAY,
    );
    expect(r.latestTest?.id).toBe('T-2');
    expect(r.status).toBe('partial');
    expect(r.reasons.map((x) => x.kind)).toContain('test_failed');
  });

  it('treats a passing test older than the cadence as overdue', () => {
    const r = evaluateControl(
      control({ testCadenceDays: 90 }),
      [fresh],
      [test({ testedAt: '2026-09-30' })],
      TODAY,
    );
    expect(r.testCurrent).toBe(false);
    expect(r.status).toBe('partial');
    expect(r.nextTestDue).toBe('2026-12-29');
  });

  it('counts a test due exactly today as current', () => {
    const r = evaluateControl(
      control({ testCadenceDays: 90 }),
      [fresh],
      [test({ testedAt: '2026-10-01' })],
      TODAY,
    );
    expect(r.testCurrent).toBe(true);
    expect(r.status).toBe('implemented');
  });

  it('blocks Implemented when the latest test passed with exceptions', () => {
    const r = evaluateControl(
      control(),
      [fresh],
      [test({ result: 'exceptions', exceptions: '2 of 25' })],
      TODAY,
    );
    expect(r.status).toBe('partial');
    expect(r.reasons.find((x) => x.kind === 'test_exceptions')?.text).toContain('2 of 25');
  });

  it('returns Not applicable with no score for out-of-scope controls', () => {
    const r = evaluateControl(control({ applicable: false, naJustification: 'No dev' }), [], [], TODAY);
    expect(r.status).toBe('not_applicable');
    expect(r.score).toBeNull();
  });

  it('tracks the earliest upcoming evidence refresh', () => {
    const r = evaluateControl(
      control(),
      [evidence({ id: 'A', collectedAt: '2026-12-20' }), evidence({ id: 'B', collectedAt: '2026-12-10' })],
      [test()],
      TODAY,
    );
    expect(r.nextEvidenceDue).toBe('2027-03-10');
  });
});

describe('evaluateAll', () => {
  it('applies one evidence item to every control it is linked to', () => {
    const c1 = control({ id: 'A' });
    const c2 = control({ id: 'B' });
    const shared = evidence({ controlIds: ['A', 'B'], collectedAt: '2026-12-01' });
    const map = evaluateAll({
      controls: [c1, c2],
      evidence: [shared],
      tests: [test({ controlId: 'A' }), test({ id: 'T-9', controlId: 'B' })],
      today: TODAY,
    });
    expect(map.get('A')?.status).toBe('implemented');
    expect(map.get('B')?.status).toBe('implemented');
  });

  it('latestTest breaks same-day ties by id', () => {
    expect(latestTest([test({ id: 'T-1' }), test({ id: 'T-2' })])?.id).toBe('T-2');
  });
});
