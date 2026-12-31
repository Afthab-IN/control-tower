import { useMemo, useRef, useState } from 'react';
import type { Control, ControlStatus } from '../domain/types';
import type { ControlEvaluation } from '../domain/status';
import { STATUS_LABEL } from '../domain/status';
export const STATES: ControlStatus[] = ['implemented', 'partial', 'not_implemented', 'not_applicable'];
export const STATE_COLORS: Record<ControlStatus, string> = {
  implemented: '#84d7c6',
  partial: '#f5bd72',
  not_implemented: '#fa806a',
  not_applicable: '#9aa9bb',
};
export const SHORT_STATUS: Record<ControlStatus, string> = {
  implemented: 'Implemented',
  partial: 'Partial',
  not_implemented: 'Missing',
  not_applicable: 'N/A',
};
type Entry = { c: Control; from: ControlStatus; to: ControlStatus; y1: number; y2: number };
const W = 1080,
  H = 335,
  TOP = 15,
  ROW = 2.75,
  GAP = 23,
  X1 = 168,
  X2 = 912;
export function Trajectory({
  controls,
  now,
  future,
  ids,
  selected,
  hover,
  onSelect,
  onHover,
  onStatus,
  statusFilter,
}: {
  controls: Control[];
  now: Map<string, ControlEvaluation>;
  future: Map<string, ControlEvaluation>;
  ids: Set<string>;
  selected?: string;
  hover: string | null;
  onSelect: (id: string) => void;
  onHover: (id: string | null) => void;
  onStatus: (s: ControlStatus) => void;
  statusFilter: string;
}) {
  const { entries, left, right } = useMemo(() => {
    const entries: Entry[] = controls.map((c) => ({
      c,
      from: now.get(c.id)!.status,
      to: future.get(c.id)!.status,
      y1: 0,
      y2: 0,
    }));
    const arrange = (side: 'from' | 'to', yKey: 'y1' | 'y2') => {
      let y = TOP;
      const groups = STATES.map((s) => {
        const group = entries
          .filter((e) => e[side] === s)
          .sort(
            (a, b) =>
              STATES.indexOf(a[side === 'from' ? 'to' : 'from']) -
                STATES.indexOf(b[side === 'from' ? 'to' : 'from']) ||
              a.c.domain.localeCompare(b.c.domain) ||
              a.c.id.localeCompare(b.c.id),
          );
        const height = Math.max(12, group.length * ROW);
        group.forEach((e, i) => (e[yKey] = y + i * ROW + ROW / 2));
        const result = { s, y, h: height, n: group.length };
        y += height + GAP;
        return result;
      });
      return groups;
    };
    const left = arrange('from', 'y1'),
      right = arrange('to', 'y2');
    return { entries, left, right };
  }, [controls, now, future]);
  const active = entries.find((e) => e.c.id === (hover ?? selected));
  const path = (e: Entry) => `M ${X1} ${e.y1} C ${X1 + 285} ${e.y1}, ${X2 - 285} ${e.y2}, ${X2} ${e.y2}`;
  const matches = entries.filter((e) => ids.has(e.c.id));
  const [keyboardId, setKeyboardId] = useState<string | null>(null);
  const strandRefs = useRef(new Map<string, SVGPathElement>());
  const focusId = matches.some((e) => e.c.id === keyboardId) ? keyboardId : matches[0]?.c.id;
  const visible = entries.filter((e) => e !== active);
  return (
    <svg
      className="sg-flow-svg"
      viewBox={`0 0 ${W} ${H}`}
      aria-label="Control trajectories from assessment date to forecast date"
    >
      <defs>
        {STATES.flatMap((from) =>
          STATES.map((to) => (
            <linearGradient key={from + to} id={`sg-${from}-${to}`} x1="0%" x2="100%" y1="0" y2="0">
              <stop offset="0" stopColor={STATE_COLORS[from]} />
              <stop offset=".32" stopColor={STATE_COLORS[from]} />
              <stop offset=".78" stopColor={STATE_COLORS[to]} />
              <stop offset="1" stopColor={STATE_COLORS[to]} />
            </linearGradient>
          )),
        )}
        <pattern id="sg-grid" width="24" height="24" patternUnits="userSpaceOnUse">
          <circle cx="0" cy="0" r=".6" fill="#7a93b3" opacity=".19" />
        </pattern>
      </defs>
      <rect x={X1 + 1} y="9" width={X2 - X1 - 2} height={H - 24} fill="url(#sg-grid)" />
      {[0.25, 0.5, 0.75].map((x) => (
        <line
          key={x}
          x1={X1 + (X2 - X1) * x}
          x2={X1 + (X2 - X1) * x}
          y1="18"
          y2={H - 19}
          stroke="#263343"
          strokeDasharray="2 7"
          strokeWidth=".65"
        />
      ))}
      <g className="sg-streams">
        {visible.map((e) => (
          <path
            key={e.c.id}
            className="sg-stream"
            d={path(e)}
            fill="none"
            stroke={e.from === e.to ? STATE_COLORS[e.from] : `url(#sg-${e.from}-${e.to})`}
            strokeWidth="2.05"
            opacity={!ids.has(e.c.id) ? 0.07 : hover ? 0.25 : e.from === e.to ? 0.68 : 0.91}
            pointerEvents="none"
          />
        ))}
        {active && ids.has(active.c.id) && (
          <g pointerEvents="none">
            <path d={path(active)} fill="none" stroke="#101c2a" strokeWidth="8" opacity=".9" />
            <path
              className="sg-stream active"
              d={path(active)}
              fill="none"
              stroke="#f2faff"
              strokeWidth="3.2"
            />
            <path
              d={path(active)}
              fill="none"
              stroke={STATE_COLORS[active.to]}
              strokeWidth="1.15"
              strokeDasharray="3 7"
              className="sg-signal-flow"
            />
            <circle cx={X1} cy={active.y1} r="4.3" fill="#f4f8ff" />
            <circle cx={X2} cy={active.y2} r="4.3" fill="#f4f8ff" />
          </g>
        )}
      </g>
      {matches.map((e) => (
        <path
          className="sg-hit"
          d={path(e)}
          key={'hit' + e.c.id}
          fill="none"
          stroke="transparent"
          strokeWidth="3.1"
          role="button"
          tabIndex={e.c.id === focusId ? 0 : -1}
          ref={(node) => {
            if (node) strandRefs.current.set(e.c.id, node);
            else strandRefs.current.delete(e.c.id);
          }}
          aria-pressed={e.c.id === selected}
          aria-label={`${e.c.title}: ${STATUS_LABEL[e.from]} to ${STATUS_LABEL[e.to]}`}
          onMouseEnter={() => onHover(e.c.id)}
          onMouseLeave={() => onHover(null)}
          onFocus={() => {
            setKeyboardId(e.c.id);
            onHover(e.c.id);
          }}
          onBlur={() => onHover(null)}
          onClick={() => onSelect(e.c.id)}
          onKeyDown={(ev) => {
            if (ev.key === 'Enter' || ev.key === ' ') {
              ev.preventDefault();
              onSelect(e.c.id);
            } else if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(ev.key)) {
              ev.preventDefault();
              const index = matches.findIndex((v) => v.c.id === e.c.id);
              const direction = ['ArrowUp', 'ArrowLeft'].includes(ev.key) ? -1 : 1;
              const destination =
                ev.key === 'Home'
                  ? 0
                  : ev.key === 'End'
                    ? matches.length - 1
                    : (index + direction + matches.length) % matches.length;
              const target = matches[destination];
              if (target) strandRefs.current.get(target.c.id)?.focus();
            }
          }}
        />
      ))}
      {left.map((g) => (
        <g
          key={'left' + g.s}
          className="sg-flow-label"
          role="button"
          tabIndex={0}
          aria-pressed={statusFilter === g.s}
          aria-label={`Filter ${STATUS_LABEL[g.s]} controls, ${g.n}`}
          onClick={() => onStatus(g.s)}
          onKeyDown={(e) => {
            if (e.key === 'Enter' || e.key === ' ') {
              e.preventDefault();
              onStatus(g.s);
            }
          }}
        >
          <rect x="2" y={g.y - 9} width="153" height={Math.max(42, g.h + 16)} rx="6" fill="transparent" />
          <rect x={X1 - 7} y={g.y} width="6" height={g.h} fill={STATE_COLORS[g.s]} rx="2" />
          <text
            x={X1 - 18}
            y={g.y + g.h / 2 + (g.h < 32 ? 7 : -1)}
            textAnchor="end"
            fontSize={g.h < 32 ? 23 : 30}
            fill="#edf4fa"
            className="sg-node-num"
          >
            {g.n}
            {g.h < 32 && (
              <tspan dx="7" fontSize="12.8" fill={STATE_COLORS[g.s]}>
                {SHORT_STATUS[g.s]}
              </tspan>
            )}
          </text>
          {g.h >= 32 && (
            <text
              x={X1 - 18}
              y={g.y + g.h / 2 + 16}
              textAnchor="end"
              fontSize="12.8"
              fill={STATE_COLORS[g.s]}
            >
              {SHORT_STATUS[g.s]}
            </text>
          )}
        </g>
      ))}
      {right.map((g) => (
        <g key={'right' + g.s}>
          <rect x={X2 + 1} y={g.y} width="6" height={g.h} fill={STATE_COLORS[g.s]} rx="2" />
          <text
            x={X2 + 18}
            y={g.y + g.h / 2 + (g.h < 32 ? 7 : -1)}
            fontSize={g.h < 32 ? 23 : 30}
            fill="#edf4fa"
            className="sg-node-num"
          >
            {g.n}
            {g.h < 32 && (
              <tspan dx="7" fontSize="12.8" fill={STATE_COLORS[g.s]}>
                {SHORT_STATUS[g.s]}
              </tspan>
            )}
          </text>
          {g.h >= 32 && (
            <text x={X2 + 18} y={g.y + g.h / 2 + 16} fontSize="12.8" fill={STATE_COLORS[g.s]}>
              {SHORT_STATUS[g.s]}
            </text>
          )}
        </g>
      ))}
    </svg>
  );
}
