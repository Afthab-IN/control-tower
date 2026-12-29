import { useEffect, useMemo, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { useData } from '../app/store';
import { daysBetween, formatShort, monthLabel, relativeDays } from '../domain/dates';
import {
  buildEvents,
  EVENT_LABEL,
  monthGrid,
  overdue,
  toIcs,
  upcoming,
  type EventKind,
} from '../domain/timeline';
import { downloadBlob, Empty, PageHead, Person, Section, Segmented } from '../ui/components';

const KINDS = Object.keys(EVENT_LABEL) as EventKind[];
const DOW = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];

export default function CalendarPage() {
  const { data, evals, today, session } = useData();
  const [kinds, setKinds] = useState<Set<EventKind>>(new Set(KINDS));
  const [scope, setScope] = useState<'all' | 'mine'>('all');
  const [y0, m0] = today.split('-').map(Number) as [number, number];
  const [ym, setYm] = useState<[number, number]>([y0, m0 - 1]);
  const loc = useLocation();

  const events = useMemo(
    () =>
      buildEvents({ ...data, evals }).filter(
        (e) => kinds.has(e.kind) && (scope === 'all' || e.ownerId === session.personId),
      ),
    [data, evals, kinds, scope, session.personId],
  );
  const late = overdue(events, today);
  const soon = upcoming(events, today, 60);
  const byDate = useMemo(() => {
    const m = new Map<string, typeof events>();
    for (const e of events) m.set(e.date, [...(m.get(e.date) ?? []), e]);
    return m;
  }, [events]);
  const weeks = monthGrid(ym[0], ym[1]);

  useEffect(() => {
    if (loc.hash === '#overdue') document.getElementById('overdue')?.scrollIntoView();
  }, [loc.hash]);

  const shift = (n: number) =>
    setYm(([y, m]) => {
      const t = m + n;
      return [y + Math.floor(t / 12), ((t % 12) + 12) % 12];
    });

  return (
    <>
      <PageHead
        kicker={`${soon.length} due in the next 60 days · ${late.length} overdue`}
        title="Compliance calendar"
        actions={
          <button
            type="button"
            className="btn"
            onClick={() =>
              downloadBlob(
                new Blob([toIcs(soon, today)], { type: 'text/calendar' }),
                `cedarline-compliance-${today}.ics`,
              )
            }
          >
            Export next 60 days (.ics)
          </button>
        }
      >
        Every evidence refresh, evidence expiry, control re-test, risk review and audit request due date,
        computed from the records themselves. Nothing here is scheduled by hand.
      </PageHead>

      <div className="filters">
        <fieldset className="field" style={{ border: 0, padding: 0, margin: 0 }}>
          <legend>Show</legend>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: '4px 16px', paddingTop: 4 }}>
            {KINDS.map((k) => (
              <label key={k} style={{ display: 'flex', gap: 6, alignItems: 'center', fontSize: 13 }}>
                <input
                  type="checkbox"
                  checked={kinds.has(k)}
                  onChange={(e) =>
                    setKinds((s) => {
                      const n = new Set(s);
                      if (e.target.checked) n.add(k);
                      else n.delete(k);
                      return n;
                    })
                  }
                />
                {EVENT_LABEL[k]}
              </label>
            ))}
          </div>
        </fieldset>
        <div className="field">
          <span>Whose</span>
          <Segmented
            label="Scope"
            value={scope}
            onChange={setScope}
            options={[
              { value: 'all', label: 'Everyone' },
              { value: 'mine', label: 'Mine' },
            ]}
          />
        </div>
      </div>

      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          margin: '8px 0 10px',
          gap: 12,
        }}
      >
        <h2 style={{ fontSize: 20, fontWeight: 500 }} aria-live="polite">
          {monthLabel(ym[0], ym[1])}
        </h2>
        <div style={{ display: 'flex', gap: 6 }}>
          <button type="button" className="btn small" onClick={() => shift(-1)} aria-label="Previous month">
            Previous
          </button>
          <button type="button" className="btn small" onClick={() => setYm([y0, m0 - 1])}>
            This month
          </button>
          <button type="button" className="btn small" onClick={() => shift(1)} aria-label="Next month">
            Next
          </button>
        </div>
      </div>
      <div className="cal" role="grid" aria-label={monthLabel(ym[0], ym[1])}>
        {DOW.map((d) => (
          <div key={d} className="cal-dow" role="columnheader">
            {d}
          </div>
        ))}
        {weeks.flat().map((d, i) => {
          if (!d) return <div key={`p${i}`} className="cal-day pad" role="gridcell" aria-hidden="true" />;
          const evs = byDate.get(d) ?? [];
          return (
            <div
              key={d}
              role="gridcell"
              className={`cal-day${d === today ? ' today' : ''}${d < today ? ' past' : ''}`}
              aria-label={`${formatShort(d)}: ${evs.length} item${evs.length === 1 ? '' : 's'}`}
            >
              <span className="d">{Number(d.slice(8))}</span>
              {evs.slice(0, 3).map((e) => (
                <Link
                  key={`${e.kind}${e.ref}`}
                  to={e.href}
                  className={`cal-ev ${e.kind}`}
                  title={`${EVENT_LABEL[e.kind]}: ${e.ref} ${e.title}`}
                >
                  {e.ref} {e.title}
                </Link>
              ))}
              {evs.length > 3 ? <span className="cal-more">+{evs.length - 3} more</span> : null}
            </div>
          );
        })}
      </div>
      <p className="faint" style={{ fontSize: 12, marginTop: 8 }}>
        Solid rule: refresh, re-test. Vermilion rule: expiry or audit due date. Dotted rule: risk review.
      </p>

      <div className="grid-12">
        <div className="span-6">
          <Section title="Overdue" id="overdue" meta={`${late.length} items`}>
            {late.length === 0 ? (
              <Empty title="Nothing overdue." />
            ) : (
              <Agenda items={late.slice().reverse()} today={today} />
            )}
          </Section>
        </div>
        <div className="span-6">
          <Section title="Next 60 days" meta={`${soon.length} items`}>
            {soon.length === 0 ? <Empty title="Nothing scheduled." /> : <Agenda items={soon} today={today} />}
          </Section>
        </div>
      </div>
    </>
  );
}

function Agenda({ items, today }: { items: ReturnType<typeof buildEvents>; today: string }) {
  return (
    <table className="ledger compact">
      <tbody>
        {items.slice(0, 40).map((e) => (
          <tr key={`${e.kind}-${e.ref}-${e.date}`}>
            <td
              className={`mono nowrap${daysBetween(e.date, today) > 0 ? ' accent' : ''}`}
              style={{ width: 70 }}
            >
              {formatShort(e.date)}
            </td>
            <td>
              <Link to={e.href} className="row-link">
                {e.title}
              </Link>
              <div className="sub">
                {EVENT_LABEL[e.kind]} · <span className="mono">{e.ref}</span> · <Person id={e.ownerId} /> ·{' '}
                {relativeDays(today, e.date)}
              </div>
            </td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}
