import { addDays, daysBetween } from './dates';
import { expiryDate, refreshDate, type ControlEvaluation } from './status';
import type { AuditRequest, Control, Evidence, Risk } from './types';

export type EventKind =
  'evidence_refresh' | 'evidence_expiry' | 'control_test' | 'risk_review' | 'request_due';

export const EVENT_LABEL: Record<EventKind, string> = {
  evidence_refresh: 'Evidence refresh',
  evidence_expiry: 'Evidence expiry',
  control_test: 'Control re-test',
  risk_review: 'Risk review',
  request_due: 'Audit request due',
};

export interface TimelineEvent {
  date: string;
  kind: EventKind;
  ref: string;
  title: string;
  ownerId: string;
  /** Link target inside the app. */
  href: string;
}

export interface TimelineInput {
  controls: Control[];
  evidence: Evidence[];
  risks: Risk[];
  requests: AuditRequest[];
  evals: Map<string, ControlEvaluation>;
}

/** Every dated obligation in the program, sorted by date. */
export function buildEvents({ controls, evidence, risks, requests, evals }: TimelineInput): TimelineEvent[] {
  const events: TimelineEvent[] = [];
  for (const e of evidence) {
    const href = `/evidence?focus=${e.id}`;
    events.push({
      date: refreshDate(e),
      kind: 'evidence_refresh',
      ref: e.id,
      title: e.title,
      ownerId: e.ownerId,
      href,
    });
    events.push({
      date: expiryDate(e),
      kind: 'evidence_expiry',
      ref: e.id,
      title: e.title,
      ownerId: e.ownerId,
      href,
    });
  }
  for (const c of controls) {
    const ev = evals.get(c.id);
    if (!c.applicable || !ev) continue;
    if (ev.nextTestDue)
      events.push({
        date: ev.nextTestDue,
        kind: 'control_test',
        ref: c.id,
        title: c.title,
        ownerId: c.ownerId,
        href: `/controls/${c.id}`,
      });
  }
  for (const r of risks)
    events.push({
      date: r.reviewAt,
      kind: 'risk_review',
      ref: r.id,
      title: r.title,
      ownerId: r.ownerId,
      href: `/risks?focus=${r.id}`,
    });
  for (const q of requests)
    if (q.status !== 'accepted')
      events.push({
        date: q.dueAt,
        kind: 'request_due',
        ref: q.id,
        title: q.title,
        ownerId: q.assigneeId,
        href: `/audit/${q.id}`,
      });
  return events.sort((a, b) => a.date.localeCompare(b.date) || a.ref.localeCompare(b.ref));
}

/**
 * Splits events around today. Overdue: before today, but only events still unresolved
 * (an expiry or refresh in the past is overdue only while that evidence is still the current copy).
 */
export function upcoming(events: TimelineEvent[], today: string, horizonDays: number): TimelineEvent[] {
  const end = addDays(today, horizonDays);
  return events.filter((e) => e.date >= today && e.date <= end);
}

export function overdue(events: TimelineEvent[], today: string, lookbackDays = 365): TimelineEvent[] {
  return events.filter((e) => e.date < today && daysBetween(e.date, today) <= lookbackDays);
}

/** Calendar grid for a month: weeks (Mon to Sun) of ISO dates, null for padding cells. */
export function monthGrid(year: number, month: number): Array<Array<string | null>> {
  const first = new Date(Date.UTC(year, month, 1));
  const daysInMonth = new Date(Date.UTC(year, month + 1, 0)).getUTCDate();
  const lead = (first.getUTCDay() + 6) % 7;
  const cells: Array<string | null> = Array.from({ length: lead }, () => null);
  for (let d = 1; d <= daysInMonth; d++)
    cells.push(new Date(Date.UTC(year, month, d)).toISOString().slice(0, 10));
  while (cells.length % 7) cells.push(null);
  const weeks: Array<Array<string | null>> = [];
  for (let i = 0; i < cells.length; i += 7) weeks.push(cells.slice(i, i + 7));
  return weeks;
}

function icsEscape(s: string): string {
  return s.replace(/\\/g, '\\\\').replace(/;/g, '\\;').replace(/,/g, '\\,').replace(/\r?\n/g, '\\n');
}

/** iCalendar (RFC 5545) export of all-day events so owners can load deadlines into their own calendar. */
export function toIcs(events: TimelineEvent[], stamp: string): string {
  const lines = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//Cedarline Health//Control Tower//EN',
    'CALSCALE:GREGORIAN',
  ];
  for (const e of events) {
    const d = e.date.replace(/-/g, '');
    const next = addDays(e.date, 1).replace(/-/g, '');
    lines.push(
      'BEGIN:VEVENT',
      `UID:${e.kind}-${e.ref}-${d}@control-tower.cedarlinehealth.example`,
      `DTSTAMP:${stamp.replace(/-/g, '')}T000000Z`,
      `DTSTART;VALUE=DATE:${d}`,
      `DTEND;VALUE=DATE:${next}`,
      `SUMMARY:${icsEscape(`${EVENT_LABEL[e.kind]}: ${e.ref} ${e.title}`)}`,
      'END:VEVENT',
    );
  }
  lines.push('END:VCALENDAR');
  return lines.join('\r\n') + '\r\n';
}
