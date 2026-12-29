import { describe, expect, it } from 'vitest';
import { evaluateAll } from './status';
import { buildEvents, monthGrid, overdue, upcoming } from './timeline';
import { control, evidence, test } from './fixtures.test-helpers';
import type { AuditRequest, Risk } from './types';

const TODAY = '2026-12-30';

describe('timeline', () => {
  const controls = [control({ testCadenceDays: 90 })];
  const ev = [evidence({ collectedAt: '2026-12-01', refreshDays: 30 })];
  const tests = [test({ testedAt: '2026-10-15' })];
  const risks = [{ id: 'R-1', title: 'r', ownerId: 'p', reviewAt: '2026-12-20' } as Risk];
  const requests = [
    { id: 'PBC-1', title: 'open', assigneeId: 'p', status: 'open', dueAt: '2027-01-05' } as AuditRequest,
    { id: 'PBC-2', title: 'done', assigneeId: 'p', status: 'accepted', dueAt: '2027-01-06' } as AuditRequest,
  ];
  const evals = evaluateAll({ controls, evidence: ev, tests, today: TODAY });
  const events = buildEvents({ controls, evidence: ev, risks, requests, evals });

  it('collects refreshes, expiries, re-tests, reviews and open request due dates in date order', () => {
    expect(events.map((e) => `${e.date} ${e.kind}`)).toEqual([
      '2026-12-20 risk_review',
      '2026-12-31 evidence_refresh',
      '2027-01-05 request_due',
      '2027-01-13 control_test',
      '2027-01-30 evidence_expiry',
    ]);
  });

  it('excludes accepted requests', () => {
    expect(events.some((e) => e.ref === 'PBC-2')).toBe(false);
  });

  it('splits upcoming and overdue around today', () => {
    expect(upcoming(events, TODAY, 14).map((e) => e.kind)).toEqual([
      'evidence_refresh',
      'request_due',
      'control_test',
    ]);
    expect(overdue(events, TODAY).map((e) => e.ref)).toEqual(['R-1']);
  });

  it('builds a Monday-first month grid', () => {
    const g = monthGrid(2027, 0); // January 2027 starts on a Friday
    expect(g[0]).toEqual([null, null, null, null, '2027-01-01', '2027-01-02', '2027-01-03']);
    expect(g.flat().filter(Boolean)).toHaveLength(31);
    expect(g.every((w) => w.length === 7)).toBe(true);
  });
});

describe('iCalendar export', () => {
  it('writes escaped all-day events', async () => {
    const { toIcs } = await import('./timeline');
    const ics = toIcs(
      [
        {
          date: '2027-01-05',
          kind: 'request_due',
          ref: 'PBC-1',
          title: 'Leavers, Q4; HR',
          ownerId: 'p',
          href: '/',
        },
      ],
      '2026-12-30',
    );
    expect(ics).toContain('DTSTART;VALUE=DATE:20270105');
    expect(ics).toContain('DTEND;VALUE=DATE:20270106');
    expect(ics).toContain('SUMMARY:Audit request due: PBC-1 Leavers\\, Q4\\; HR');
    expect(ics.startsWith('BEGIN:VCALENDAR\r\n')).toBe(true);
  });
});
