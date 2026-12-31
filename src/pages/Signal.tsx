import { useEffect, useMemo, useState, useRef } from 'react';
import { Link } from 'react-router-dom';
import { useData } from '../app/store';
import { useLocalFlag } from '../app/hooks';
import { DOMAINS } from '../data/controls';
import { person } from '../data/people';
import { evaluateAll, freshness, refreshDate, STATUS_LABEL, statusCounts } from '../domain/status';
import { FRAMEWORK_META } from '../domain/catalog';
import { evaluateFramework } from '../domain/readiness';
import { addDays, formatDate, formatShort } from '../domain/dates';
import { band, BAND_LABEL, currentResidual, score } from '../domain/risk';
import { can } from '../domain/permissions';
import { FRAMEWORK_IDS, type FrameworkId, type ControlStatus, type Evidence } from '../domain/types';
import { buildEvents, overdue, upcoming } from '../domain/timeline';
import { EvidenceDialog, RefreshDialog, TestDialog } from '../ui/forms';
import { Icon } from '../ui/NexusIcon';
import { computeGaps } from '../domain/gaps';
import { Trajectory, STATE_COLORS, SHORT_STATUS, STATES } from './Trajectory';

const STATUS_RANK: Record<ControlStatus, number> = {
  implemented: 0,
  partial: 1,
  not_implemented: 2,
  not_applicable: 0,
};
const COLORS: Record<ControlStatus, string> = {
  implemented: '#237c70',
  partial: '#865617',
  not_implemented: '#a43e21',
  not_applicable: '#586675',
};
const glyph = (s: ControlStatus) =>
  s === 'implemented' ? '✓' : s === 'partial' ? '·' : s === 'not_implemented' ? '!' : '–';
function StatusMark({ status }: { status: ControlStatus }) {
  return (
    <span className={'md-status-mark ' + status} style={{ '--state': COLORS[status] } as React.CSSProperties}>
      {glyph(status)}
    </span>
  );
}
type Filter = 'all' | 'gaps' | 'drift' | ControlStatus;
export function Signal() {
  const { data, evals, frameworks, gaps, today, asOfOffset, session } = useData();
  const [horizon, setHorizon] = useState(90),
    [playing, setPlaying] = useState(false),
    [mode, setMode] = useState<'trajectory' | 'inventory'>(() =>
      window.matchMedia('(max-width: 720px)').matches ? 'inventory' : 'trajectory',
    );
  const [hideGuide, setHideGuide] = useLocalFlag('ct.signal.guide.hidden');
  const [guide, setGuide] = useState(false);
  useEffect(() => {
    document.title = 'Control outlook | SIGNAL · Control Tower';
  }, []);
  const inspectorRef = useRef<HTMLDivElement>(null);
  const [filter, setFilter] = useState<Filter>('all'),
    [fw, setFw] = useState<FrameworkId | 'all'>('all'),
    [domain, setDomain] = useState('all'),
    [search, setSearch] = useState('');
  const [selected, setSelected] = useState<string | null>(null),
    [inspect, setInspect] = useState(false),
    [hover, setHover] = useState<string | null>(null),
    [tab, setTab] = useState<'overview' | 'evidence' | 'links'>('overview');
  const [queue, setQueue] = useState<'priority' | 'drift' | 'due'>('priority');
  const [adding, setAdding] = useState(false),
    [testing, setTesting] = useState(false),
    [refreshing, setRefreshing] = useState<Evidence | null>(null);
  const futureDate = addDays(today, horizon),
    live = asOfOffset === 0;
  const future = useMemo(
    () =>
      evaluateAll({ controls: data.controls, evidence: data.evidence, tests: data.tests, today: futureDate }),
    [data, futureDate],
  );
  const futureGaps = useMemo(() => computeGaps(data.controls, future, data.risks), [data, future]);
  const projected = useMemo(
    () =>
      Object.fromEntries(
        FRAMEWORK_IDS.map((f) => [f, evaluateFramework(f, data.controls, future, data.decisions).score ?? 0]),
      ) as Record<FrameworkId, number>,
    [data, future],
  );
  const scenarios = useMemo(
    () =>
      Array.from({ length: 19 }, (_, i) => {
        const day = i * 5;
        const e = evaluateAll({
          controls: data.controls,
          evidence: data.evidence,
          tests: data.tests,
          today: addDays(today, day),
        });
        return { day, gaps: computeGaps(data.controls, e, data.risks).length };
      }),
    [data, today],
  );
  const count = statusCounts(evals.values());
  const drift = data.controls.filter(
    (c) => STATUS_RANK[future.get(c.id)!.status] > STATUS_RANK[evals.get(c.id)!.status],
  );
  const driftSet = new Set(drift.map((c) => c.id));
  const events = buildEvents({ ...data, evals }),
    late = overdue(events, today),
    next = upcoming(events, today, 30).slice(0, 5);
  useEffect(() => {
    if (!playing) return;
    if (horizon >= 90) {
      setPlaying(false);
      return;
    }
    const t = window.setTimeout(() => setHorizon((v) => Math.min(90, v + 3)), 130);
    return () => window.clearTimeout(t);
  }, [playing, horizon]);
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && inspect && !adding && !testing && !refreshing) {
        setInspect(false);
        setSelected(null);
        window.requestAnimationFrame(() => prior.current?.focus({ preventScroll: true }));
      }
    };
    window.addEventListener('keydown', key);
    return () => window.removeEventListener('keydown', key);
  }, [adding, testing, refreshing, inspect]);
  const matched = data.controls.filter((c) => {
    const s = evals.get(c.id)!.status;
    return (
      (filter === 'all' ||
        (filter === 'gaps' && (s === 'partial' || s === 'not_implemented')) ||
        (filter === 'drift' && driftSet.has(c.id)) ||
        s === filter) &&
      (fw === 'all' || c.mappings[fw].length > 0) &&
      (domain === 'all' || c.domain === domain) &&
      (!search || [c.title, c.id, DOMAINS[c.domain]].join(' ').toLowerCase().includes(search.toLowerCase()))
    );
  });
  const ids = new Set(matched.map((c) => c.id)),
    current = data.controls.find((c) => c.id === selected),
    hovered = data.controls.find((c) => c.id === hover),
    focus = hovered ?? current,
    ev = current ? evals.get(current.id) : undefined;
  const evidence = data.evidence.filter((x) => current && x.controlIds.includes(current.id)),
    risks = data.risks.filter((x) => current && x.controlIds.includes(current.id)),
    requests = data.requests.filter((x) => current && x.controlId === current.id),
    gap = gaps.find((g) => g.controlId === current?.id);
  const clear = () => {
    setSearch('');
    setFilter('all');
    setFw('all');
    setDomain('all');
    setHover(null);
  };
  const prior = useRef<HTMLElement | null>(null);
  const select = (id: string) => {
    prior.current = document.activeElement as HTMLElement;
    setSelected(id);
    setTab('overview');
    setInspect(true);
    setHover(null);
    window.requestAnimationFrame(() => {
      inspectorRef.current?.focus({ preventScroll: true });
      if (window.matchMedia('(max-width:720px)').matches)
        inspectorRef.current?.scrollIntoView({ block: 'start', behavior: 'instant' });
    });
  };
  const close = () => {
    setInspect(false);
    setSelected(null);
    window.requestAnimationFrame(() => prior.current?.focus({ preventScroll: true }));
  };
  const setDay = (day: number) => {
    setPlaying(false);
    setHorizon(day);
  };
  const isFiltered = filter !== 'all' || fw !== 'all' || domain !== 'all' || search !== '';
  const allowedAdd =
      !!current &&
      current.applicable &&
      can(session, { type: 'evidence.create', controls: [current] }).allowed,
    allowedTest = !!current && can(session, { type: 'test.record', control: current }).allowed;
  const priority = gaps.filter((g) => ids.has(g.controlId)).slice(0, 5);
  const driftQueue = futureGaps.filter((g) => driftSet.has(g.controlId) && ids.has(g.controlId)).slice(0, 5);
  const maxGap = Math.max(1, ...scenarios.map((x) => x.gaps));
  const chartY = (n: number) => 31 - (n / maxGap) * 27;
  return (
    <div className="signal">
      <header className="sg-heading">
        <div className="sg-heading-description">
          <div className="sg-workspace-label">
            <span className="sg-org-dot" /> Cedarline Health <span className="sg-slash">/</span> Compliance
          </div>
          <h1>
            Control outlook<span>.</span>
          </h1>
          <p className="sg-purpose">Forecast control readiness and evidence decay across four frameworks.</p>
          <p>
            {data.controls.length} controls <span>·</span> {Object.keys(DOMAINS).length} domains{' '}
            <span>·</span> {formatDate(today)}
          </p>
        </div>
        <div className="sg-head-summary">
          <button
            className={'sg-head-number' + (filter === 'gaps' ? ' active' : '')}
            onClick={() => {
              setQueue('priority');
              setFilter(filter === 'gaps' ? 'all' : 'gaps');
            }}
          >
            <span className="sg-head-label">Open gaps</span>
            <strong>
              {gaps.length}
              <i className="sg-status-small" />
            </strong>
            <span>
              {count.not_implemented} missing · {count.partial} partial
            </span>
          </button>
          <div className="sg-head-arrow">
            <Icon name="arrow" width="25" height="25" />
          </div>
          <button
            className={'sg-head-number sg-projection' + (filter === 'drift' ? ' active' : '')}
            onClick={() => {
              setQueue('drift');
              setFilter(filter === 'drift' ? 'all' : 'drift');
            }}
          >
            <span className="sg-head-label">Projected at +{horizon}d</span>
            <strong>
              {futureGaps.length}
              <small>
                {futureGaps.length - gaps.length >= 0 ? '+' : ''}
                {futureGaps.length - gaps.length}
              </small>
            </strong>
            <span>Without remediation</span>
          </button>
        </div>
      </header>

      <div className="sg-utility">
        <Link to="/operational-overview">Operational overview</Link>
        <Link to="/report">Auditor report</Link>
        {!hideGuide && (
          <button type="button" aria-expanded={guide} onClick={() => setGuide((v) => !v)}>
            Start here
          </button>
        )}
        {hideGuide && (
          <button
            type="button"
            onClick={() => {
              setHideGuide(false);
              setGuide(true);
            }}
          >
            Show guide
          </button>
        )}
      </div>
      {guide && !hideGuide && (
        <section className="sg-guide" aria-label="Quick guide">
          <p>
            Every line represents one control. Move the forecast to see which controls lose readiness as
            evidence ages. Select a control to inspect evidence, tests and risks.
          </p>
          <button
            className="btn"
            onClick={() => {
              setHideGuide(true);
              setGuide(false);
            }}
          >
            Hide this panel
          </button>
        </section>
      )}
      <div className="sg-workspace">
        <section className="sg-board" aria-label="Control trajectories">
          <div className="sg-board-head">
            <div>
              <div className="sg-board-title">
                <span className="sg-live-point" />
                Control trajectories
              </div>
              <p>Compare control status over time</p>
            </div>
            <div className="sg-view-toggle" aria-label="Visualization mode">
              <button
                aria-pressed={mode === 'trajectory'}
                onClick={() => {
                  setMode('trajectory');
                  setHover(null);
                }}
              >
                <Icon name="activity" width="15" height="15" /> Flow
              </button>
              <button
                aria-pressed={mode === 'inventory'}
                onClick={() => {
                  setMode('inventory');
                  setHover(null);
                }}
              >
                <Icon name="list" width="15" height="15" /> Inventory
              </button>
            </div>
          </div>
          <div className="sg-timeline">
            <div className="sg-timeline-info">
              <span>Forecast horizon</span>
              <strong>
                {horizon}
                <small> days</small>
              </strong>
            </div>
            <button
              className="sg-play"
              aria-label={playing ? 'Pause forecast' : 'Play forecast'}
              onClick={() => {
                if (playing) setPlaying(false);
                else {
                  if (horizon >= 90) setHorizon(0);
                  setPlaying(true);
                }
              }}
            >
              <Icon name={playing ? 'pause' : 'play'} width="20" height="20" />
            </button>
            <div className="sg-scrubber">
              <svg
                viewBox="0 0 450 34"
                preserveAspectRatio="none"
                aria-label="Total projected gaps over 90 days"
              >
                <path
                  d={`M0 34 L${scenarios.map((s) => s.day * 5 + ',' + chartY(s.gaps)).join(' L')} L450 34Z`}
                  fill="#f2bc7122"
                />
                <polyline
                  points={scenarios.map((s) => s.day * 5 + ',' + chartY(s.gaps)).join(' ')}
                  stroke="#efbf80"
                  strokeWidth="1.6"
                  vectorEffect="non-scaling-stroke"
                  fill="none"
                />
                <line
                  x1={horizon * 5}
                  x2={horizon * 5}
                  y1="0"
                  y2="34"
                  stroke="#e7eff7"
                  strokeWidth="1"
                  vectorEffect="non-scaling-stroke"
                />
                <circle cx={horizon * 5} cy={chartY(futureGaps.length)} r="3" fill="#fef1d8" />
              </svg>
              <input
                type="range"
                aria-label="Forecast horizon in days"
                min={0}
                max={90}
                value={horizon}
                style={{ '--progress': (horizon / 90) * 100 + '%' } as React.CSSProperties}
                onChange={(e) => setDay(Number(e.target.value))}
              />
              <div className="sg-ticks">
                {[0, 30, 60, 90].map((d) => (
                  <button aria-pressed={d === horizon} onClick={() => setDay(d)} key={d}>
                    {d === 0 ? 'Today' : `+${d}d`}
                  </button>
                ))}
              </div>
            </div>
          </div>
          <div className="sg-filterbar">
            <label className="sg-find">
              <Icon name="search" width="16" height="16" />
              <input
                placeholder="Find a control"
                aria-label="Find a control"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
              />
            </label>
            <select aria-label="Filter by domain" value={domain} onChange={(e) => setDomain(e.target.value)}>
              <option value="all">All domains</option>
              {Object.entries(DOMAINS).map(([key, title]) => (
                <option key={key} value={key}>
                  {title}
                </option>
              ))}
            </select>
            <select
              aria-label="Filter by status"
              value={filter}
              onChange={(e) => setFilter(e.target.value as Filter)}
            >
              <option value="all">All statuses</option>
              <option value="gaps">Open gaps</option>
              <option value="drift">Future deterioration</option>
              {STATES.map((s) => (
                <option value={s} key={s}>
                  {STATUS_LABEL[s]}
                </option>
              ))}
            </select>
            {isFiltered ? (
              <button className="sg-reset" onClick={clear}>
                Reset <Icon name="close" width="13" height="13" />
              </button>
            ) : (
              <span className="sg-filter-count">{matched.length} controls</span>
            )}
          </div>
          {mode === 'trajectory' ? (
            <>
              <div className="sg-diagram-head">
                <div>
                  <span className="sg-date-label">Assessment</span>
                  <strong>{formatShort(today)}</strong>
                </div>
                <div className="sg-diagram-middle">
                  <span /> <span>{horizon === 0 ? 'Same date' : `+${horizon} days`}</span> <span />
                </div>
                <div>
                  <span className="sg-date-label">Forecast</span>
                  <strong>{formatShort(futureDate)}</strong>
                </div>
              </div>
              <div className="sg-visual">
                <Trajectory
                  controls={data.controls}
                  now={evals}
                  future={future}
                  ids={ids}
                  selected={selected ?? undefined}
                  hover={hover}
                  onSelect={select}
                  onHover={setHover}
                  statusFilter={filter}
                  onStatus={(s) => setFilter(filter === s ? 'all' : s)}
                />
                {!matched.length && (
                  <div className="sg-no-results">
                    No controls match your filters. <button onClick={clear}>Reset filters</button>
                  </div>
                )}
              </div>
            </>
          ) : (
            <div className="sg-inventory">
              <div className="sg-inventory-key">
                {STATES.map((s) => (
                  <button
                    key={s}
                    aria-pressed={filter === s}
                    onClick={() => setFilter(filter === s ? 'all' : s)}
                  >
                    <i style={{ background: STATE_COLORS[s] }} />
                    {SHORT_STATUS[s]}
                  </button>
                ))}
              </div>
              <div className="sg-inventory-header">
                <span>Control domain</span>
                <span>Control health · assessment → forecast</span>
                <span>At risk</span>
              </div>
              {Object.entries(DOMAINS).map(([key, title]) => {
                const cs = matched.filter((c) => c.domain === key);
                return (
                  cs.length > 0 && (
                    <div className="sg-inventory-row" key={key}>
                      <button
                        className="sg-inventory-domain"
                        onClick={() => setDomain(domain === key ? 'all' : key)}
                      >
                        <span>{title}</span>
                        <small>{cs.length} controls</small>
                      </button>
                      <div className="sg-inventory-tiles">
                        {cs.map((c) => {
                          const before = evals.get(c.id)!.status,
                            after = future.get(c.id)!.status;
                          return (
                            <button
                              key={c.id}
                              aria-label={
                                c.title + ' · ' + STATUS_LABEL[before] + ' to ' + STATUS_LABEL[after]
                              }
                              title={c.title}
                              aria-pressed={selected === c.id}
                              onClick={() => select(c.id)}
                              onMouseEnter={() => setHover(c.id)}
                              onMouseLeave={() => setHover(null)}
                              onFocus={() => setHover(c.id)}
                              onBlur={() => setHover(null)}
                            >
                              <span className="sg-tile-half" style={{ background: STATE_COLORS[before] }} />
                              <span className="sg-tile-half" style={{ background: STATE_COLORS[after] }} />
                              <small className="sg-tile-id">{c.id.split('-').at(-1)}</small>
                              <span className="sg-tile-detail">
                                <strong>{c.title}</strong>
                                <span>
                                  {c.id} · {SHORT_STATUS[before]} to {SHORT_STATUS[after]}
                                </span>
                              </span>
                            </button>
                          );
                        })}
                      </div>
                      <strong>{cs.filter((c) => driftSet.has(c.id)).length}</strong>
                    </div>
                  )
                );
              })}
              {!matched.length && (
                <div className="sg-empty">
                  No matching controls. <button onClick={clear}>Reset filters</button>
                </div>
              )}
            </div>
          )}
          <div className="sg-control-focus" aria-live="polite">
            {focus ? (
              <>
                <code>{focus.id}</code>
                <strong>{focus.title}</strong>
                <span className="sg-compare-state">
                  <i style={{ background: STATE_COLORS[evals.get(focus.id)!.status] }} />
                  {SHORT_STATUS[evals.get(focus.id)!.status]}
                  <Icon name="arrow" width="12" height="12" />
                  <i style={{ background: STATE_COLORS[future.get(focus.id)!.status] }} />
                  {SHORT_STATUS[future.get(focus.id)!.status]}
                </span>
                <button onClick={() => select(focus.id)}>
                  Inspect <Icon name="arrow" width="13" height="13" />
                </button>
              </>
            ) : (
              <>
                <span className="sg-focus-help">
                  <span className="sg-line-key" />{' '}
                  {mode === 'trajectory'
                    ? 'Select a strand to inspect. Use arrow keys to move between strands.'
                    : 'Select a control to compare its assessment and forecast.'}
                </span>
                <span>
                  {drift.length} deteriorate by {formatShort(futureDate)}
                </span>
              </>
            )}
          </div>
        </section>

        <aside className="sg-attention" aria-label={inspect ? 'Control inspector' : 'Attention queue'}>
          {!inspect && (
            <>
              <div className="sg-attention-heading">
                <div>
                  <h2>Attention</h2>
                  <span>
                    {matched.length === data.controls.length
                      ? 'All domains'
                      : matched.length + ' matching controls'}
                  </span>
                </div>
                <Link to="/calendar" className="sg-overdue-link">
                  <span>
                    <Icon name="clock" width="13" height="13" /> {late.length} overdue
                  </span>
                  <Icon name="external" width="13" height="13" />
                </Link>
              </div>
              <div className="sg-queue-tabs" aria-label="Attention queue type">
                {(['priority', 'drift', 'due'] as const).map((q) => (
                  <button
                    aria-pressed={queue === q}
                    onClick={() => {
                      setQueue(q);
                      if (q === 'drift') {
                        setFilter('drift');
                      } else if (filter === 'drift') setFilter('all');
                    }}
                    key={q}
                  >
                    {q === 'priority' ? 'Priority' : q === 'drift' ? 'At risk' : 'Upcoming'}
                  </button>
                ))}
              </div>
              <div className="sg-queue-list">
                {queue !== 'due'
                  ? (queue === 'priority' ? priority : driftQueue).map((g, i) => {
                      const c = data.controls.find((c) => c.id === g.controlId)!;
                      const status =
                        queue === 'priority' ? evals.get(c.id)!.status : future.get(c.id)!.status;
                      return (
                        <button
                          className="sg-queue-item"
                          onClick={() => select(c.id)}
                          onMouseEnter={() => setHover(c.id)}
                          onMouseLeave={() => setHover(null)}
                          key={c.id}
                        >
                          <span className="sg-rank">{String(i + 1).padStart(2, '0')}</span>
                          <div>
                            <span className="sg-queue-code">
                              {c.id} <span>·</span> {DOMAINS[c.domain]}
                            </span>
                            <strong>{c.title}</strong>
                            <small>{g.action}</small>
                          </div>
                          <span className="sg-queue-tail">
                            <StatusMark status={status} />
                            <Icon name="chevron" width="14" height="14" />
                          </span>
                        </button>
                      );
                    })
                  : next.map((e) => (
                      <Link className="sg-queue-item" key={e.ref + e.kind} to={e.href}>
                        <span className="sg-rank">{formatShort(e.date).split(' ')[0]}</span>
                        <div>
                          <span className="sg-queue-code">{formatShort(e.date)}</span>
                          <strong>{e.title}</strong>
                          <small>{e.kind.replaceAll('_', ' ')}</small>
                        </div>
                        <Icon name="chevron" width="14" height="14" />
                      </Link>
                    ))}
                {((queue === 'priority' && !priority.length) ||
                  (queue === 'drift' && !driftQueue.length) ||
                  (queue === 'due' && !next.length)) && (
                  <div className="sg-empty-light">Nothing to review in this view.</div>
                )}
              </div>
              <Link to={queue === 'due' ? '/calendar' : '/frameworks'} className="sg-queue-footer">
                {queue === 'due' ? 'Open calendar' : 'Explore all gaps'}
                <Icon name="arrow" width="17" height="17" />
              </Link>
            </>
          )}
          {inspect && current && ev && (
            <div className="sg-inspector" tabIndex={-1} ref={inspectorRef} aria-label="Selected control">
              <div className="sg-inspector-top">
                <button onClick={close}>
                  <Icon name="arrow" width="14" height="14" style={{ transform: 'rotate(180deg)' }} />{' '}
                  Attention
                </button>
                <code>{current.id}</code>
                <button aria-label="Close inspector" onClick={close}>
                  <Icon name="close" width="20" height="20" />
                </button>
              </div>
              <div className="sg-inspector-title">
                <p>
                  <StatusMark status={ev.status} /> {STATUS_LABEL[ev.status]}
                </p>
                <h2>{current.title}</h2>
                <small>
                  {DOMAINS[current.domain]} · {person(current.ownerId).name}
                </small>
              </div>
              <div className="sg-inspector-drift">
                <span>Projected at {formatShort(futureDate)}</span>
                <strong>
                  <StatusMark status={future.get(current.id)!.status} />{' '}
                  {STATUS_LABEL[future.get(current.id)!.status]}
                </strong>
              </div>
              <div className="md-ins-tabs" role="tablist" aria-label="Control details">
                {(['overview', 'evidence', 'links'] as const).map((t) => (
                  <button
                    key={t}
                    type="button"
                    role="tab"
                    aria-selected={tab === t}
                    onClick={() => setTab(t)}
                  >
                    {t === 'overview' ? 'Assessment' : t === 'evidence' ? 'Evidence' : 'Links'}
                  </button>
                ))}
              </div>
              <div className="md-ins-body" key={current.id + tab}>
                {tab === 'overview' && (
                  <>
                    <div className="md-recommend">
                      <span>{gap ? 'Recommended action' : 'Current standing'}</span>
                      <strong>
                        {gap?.action ??
                          (ev.status === 'not_applicable' ? 'Not applicable' : 'No blocking gaps')}
                      </strong>
                    </div>
                    <h3>Assessment</h3>
                    {ev.reasons.length ? (
                      ev.reasons.map((r, i) => (
                        <p key={i} className="md-reason">
                          <i style={{ background: r.blocking ? '#c78b3c' : '#368779' }} />
                          {r.text}
                        </p>
                      ))
                    ) : (
                      <p>Evidence and testing meet the control criteria.</p>
                    )}
                    <h3>Latest test</h3>
                    <p>
                      {ev.latestTest
                        ? formatDate(ev.latestTest.testedAt) + ' · ' + ev.latestTest.result
                        : 'Not recorded'}
                    </p>
                    {ev.nextTestDue && <p>Next test: {formatDate(ev.nextTestDue)}</p>}
                    <h3>Control statement</h3>
                    <p>{current.statement}</p>
                  </>
                )}
                {tab === 'evidence' && (
                  <>
                    <h3>Linked evidence ({evidence.length})</h3>
                    {evidence.map((e) => (
                      <div key={e.id} className="md-evidence-row">
                        <Link to={'/evidence?focus=' + e.id}>
                          <strong>{e.title}</strong>
                          <small>
                            {e.source} · {formatDate(refreshDate(e))}
                          </small>
                          <small>{freshness(e, today)}</small>
                        </Link>
                        {live &&
                          can(session, {
                            type: 'evidence.update',
                            evidence: e,
                            controls: data.controls.filter((c) => e.controlIds.includes(c.id)),
                          }).allowed && (
                            <button
                              onClick={() => setRefreshing(e)}
                              aria-label={'Refresh ' + e.title}
                              title={'Refresh ' + e.title}
                            >
                              <Icon name="refresh" width="16" height="16" />
                            </button>
                          )}
                      </div>
                    ))}
                    {!evidence.length && <p>No linked evidence.</p>}
                    <Link to="/evidence" className="md-all-link">
                      Evidence locker <Icon name="arrow" width="15" height="15" />
                    </Link>
                  </>
                )}
                {tab === 'links' && (
                  <>
                    <h3>Framework requirements</h3>
                    {FRAMEWORK_IDS.map((f) => (
                      <Link key={f} className="md-link-row" to={'/frameworks/' + f}>
                        <strong>{FRAMEWORK_META[f].short}</strong>
                        <small>{current.mappings[f].join(' · ') || 'Not mapped'}</small>
                      </Link>
                    ))}
                    <h3>Linked risks</h3>
                    {risks.map((r) => {
                      const n = score(currentResidual(r, evals));
                      return (
                        <Link key={r.id} className="md-link-row" to={'/risks?focus=' + r.id}>
                          <strong>{r.title}</strong>
                          <small>
                            {n} · {BAND_LABEL[band(n)]}
                          </small>
                        </Link>
                      );
                    })}
                    {!risks.length && <p>No mapped risks.</p>}
                    {requests.length > 0 && (
                      <>
                        <h3>Audit requests</h3>
                        {requests.map((r) => (
                          <Link className="md-link-row" key={r.id} to={'/audit/' + r.id}>
                            <strong>{r.title}</strong>
                            <small>{r.status}</small>
                          </Link>
                        ))}
                      </>
                    )}
                  </>
                )}
              </div>
              <div className="md-ins-actions">
                <Link className="md-primary" to={'/controls/' + current.id}>
                  Open full record <Icon name="arrow" width="18" height="18" />
                </Link>
                <div>
                  {allowedAdd && (
                    <button disabled={!live} onClick={() => setAdding(true)}>
                      <Icon name="plus" width="14" height="14" /> Evidence
                    </button>
                  )}
                  {allowedTest && (
                    <button disabled={!live} onClick={() => setTesting(true)}>
                      <Icon name="check" width="14" height="14" /> Record test
                    </button>
                  )}
                </div>
                {!live && <small>Return to today to edit records.</small>}
              </div>
            </div>
          )}
        </aside>
      </div>
      <section className="sg-frameworks" aria-label="Framework readiness comparison">
        <div className="sg-fw-heading">
          <h2>Framework readiness</h2>
          <p>
            Current <span>→</span> projected
          </p>
          <Link to="/frameworks">
            View readiness <Icon name="external" width="13" height="13" />
          </Link>
        </div>
        {FRAMEWORK_IDS.map((f) => {
          const a = frameworks[f].score ?? 0,
            b = projected[f];
          return (
            <button
              className="sg-fw-meter"
              data-testid={`score-${f}`}
              key={f}
              aria-pressed={fw === f}
              onClick={() => setFw(fw === f ? 'all' : f)}
            >
              <span>
                {FRAMEWORK_META[f].short}
                <Icon name="chevron" width="11" height="11" />
              </span>
              <div>
                <strong>
                  {a}
                  <small>%</small>
                </strong>
                <Icon name="arrow" width="16" height="16" />
                <strong>
                  {b}
                  <small>%</small>
                </strong>
              </div>
              <div className="sg-meter-bar">
                <span style={{ width: `${a}%` }} />
                <span style={{ width: `${b}%` }} />
              </div>
              <small>
                {b - a === 0
                  ? 'No change'
                  : `${b - a > 0 ? '+' : ''}${b - a} pts by ${formatShort(futureDate)}`}
              </small>
            </button>
          );
        })}
      </section>
      {current && adding && (
        <EvidenceDialog
          key={current.id}
          presetControlId={current.id}
          open={adding}
          onClose={() => setAdding(false)}
        />
      )}
      {current && testing && (
        <TestDialog control={current} open={testing} onClose={() => setTesting(false)} />
      )}
      {refreshing && <RefreshDialog evidence={refreshing} onClose={() => setRefreshing(null)} />}
    </div>
  );
}
