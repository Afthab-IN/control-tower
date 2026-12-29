import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import { db } from '../data/db';
import { PEOPLE, person } from '../data/people';
import { createRepo, ValidationError, type Repo } from '../data/repo';
import type { Dataset } from '../data/seed';
import { bus, type SyncMessage } from '../data/sync';
import { addDays, isoToday } from '../domain/dates';
import { computeGaps, type Gap } from '../domain/gaps';
import { PermissionError, ROLE_LABEL } from '../domain/permissions';
import { evaluateFramework, type FrameworkResult } from '../domain/readiness';
import { evaluateAll, type ControlEvaluation } from '../domain/status';
import {
  FRAMEWORK_IDS,
  type FrameworkId,
  type Role,
  type Session,
  type StoredFileMeta,
} from '../domain/types';

export interface Snapshot extends Omit<Dataset, 'log'> {
  files: StoredFileMeta[];
  logCount: number;
  seededAt: string;
}

export interface Toast {
  id: number;
  tone: 'ok' | 'error' | 'remote';
  text: string;
}

interface AppState {
  status: 'loading' | 'ready' | 'error';
  error?: string;
  data: Snapshot | null;
  session: Session;
  setSession: (s: Session) => void;
  asOfOffset: number;
  setAsOfOffset: (n: number) => void;
  today: string;
  evals: Map<string, ControlEvaluation>;
  frameworks: Record<FrameworkId, FrameworkResult>;
  gaps: Gap[];
  repo: Repo;
  revision: number;
  /** Runs a write, shows success or the permission/validation message. Returns true on success. */
  run: (fn: () => Promise<unknown>, success?: string) => Promise<boolean>;
  toasts: Toast[];
  dismissToast: (id: number) => void;
  lastRemote: SyncMessage | null;
}

const Ctx = createContext<AppState | null>(null);

const SESSION_KEY = 'ct.session';
const ASOF_KEY = 'ct.asof';

function initialSession(): Session {
  const params = new URLSearchParams(window.location.search);
  const as = params.get('as') as Role | null;
  if (as && ['admin', 'owner', 'auditor'].includes(as)) {
    const p = PEOPLE.find((x) => x.roles.includes(as));
    const s: Session = { role: as, personId: as === 'owner' ? 'p-daniel' : (p?.id ?? 'p-renata') };
    sessionStorage.setItem(SESSION_KEY, JSON.stringify(s));
    params.delete('as');
    const qs = params.toString();
    window.history.replaceState(
      null,
      '',
      `${window.location.pathname}${qs ? `?${qs}` : ''}${window.location.hash}`,
    );
    return s;
  }
  try {
    const raw = sessionStorage.getItem(SESSION_KEY);
    if (raw) {
      const s = JSON.parse(raw) as Session;
      if (person(s.personId).roles.includes(s.role)) return s;
    }
  } catch {
    /* fall through to default */
  }
  return { role: 'admin', personId: 'p-renata' };
}

let toastSeq = 0;

export function AppProvider({ children }: { children: ReactNode }) {
  const [status, setStatus] = useState<AppState['status']>('loading');
  const [error, setError] = useState<string>();
  const [data, setData] = useState<Snapshot | null>(null);
  const [session, setSessionState] = useState<Session>(initialSession);
  const [asOfOffset, setAsOfState] = useState<number>(
    () => Number(sessionStorage.getItem(ASOF_KEY) ?? 0) || 0,
  );
  const [revision, setRevision] = useState(0);
  const [toasts, setToasts] = useState<Toast[]>([]);
  const [lastRemote, setLastRemote] = useState<SyncMessage | null>(null);
  const repo = useMemo(() => createRepo(db, (e) => bus.publish(e)), []);
  const loadSeq = useRef(0);

  const pushToast = useCallback((tone: Toast['tone'], text: string) => {
    const id = ++toastSeq;
    setToasts((t) => [...t.slice(-3), { id, tone, text }]);
    window.setTimeout(() => setToasts((t) => t.filter((x) => x.id !== id)), tone === 'error' ? 7000 : 4500);
  }, []);

  const load = useCallback(async () => {
    const seq = ++loadSeq.current;
    try {
      if (!(await repo.isSeeded())) await repo.seed();
      const [controls, evidence, tests, risks, requests, comments, decisions, files, logCount, meta] =
        await Promise.all([
          db.controls.toArray(),
          db.evidence.toArray(),
          db.tests.toArray(),
          db.risks.toArray(),
          db.requests.toArray(),
          db.comments.toArray(),
          db.decisions.toArray(),
          db.files.toArray(),
          db.log.count(),
          db.meta.get('seededAt'),
        ]);
      if (seq !== loadSeq.current) return;
      controls.sort((a, b) => a.id.localeCompare(b.id));
      evidence.sort((a, b) => a.id.localeCompare(b.id));
      requests.sort((a, b) => b.id.localeCompare(a.id));
      setData({
        controls,
        evidence,
        tests,
        risks: risks.sort((a, b) => a.id.localeCompare(b.id)),
        requests,
        comments: comments.sort((a, b) => a.createdAt.localeCompare(b.createdAt)),
        decisions,
        files: files.map(({ data: _blob, ...m }) => m),
        logCount,
        seededAt: meta?.value ?? isoToday(),
      });
      setStatus('ready');
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
      setStatus('error');
    }
  }, [repo]);

  useEffect(() => {
    void load();
  }, [load, revision]);

  useEffect(
    () =>
      bus.subscribe((msg, remote) => {
        setRevision((r) => r + 1);
        if (remote) {
          setLastRemote(msg);
          pushToast(
            'remote',
            `${msg.actorName} (${ROLE_LABEL[msg.role as Role] ?? 'System'}) in another tab: ${describe(msg)}`,
          );
        }
      }),
    [pushToast],
  );

  const setSession = useCallback((s: Session) => {
    sessionStorage.setItem(SESSION_KEY, JSON.stringify(s));
    setSessionState(s);
  }, []);

  const setAsOfOffset = useCallback((n: number) => {
    sessionStorage.setItem(ASOF_KEY, String(n));
    setAsOfState(n);
  }, []);

  const today = addDays(isoToday(), asOfOffset);

  const evals = useMemo(
    () =>
      data
        ? evaluateAll({ controls: data.controls, evidence: data.evidence, tests: data.tests, today })
        : new Map(),
    [data, today],
  );

  const frameworks = useMemo(() => {
    const out = {} as Record<FrameworkId, FrameworkResult>;
    for (const fw of FRAMEWORK_IDS)
      out[fw] = evaluateFramework(fw, data?.controls ?? [], evals, data?.decisions ?? []);
    return out;
  }, [data, evals]);

  const gaps = useMemo(() => (data ? computeGaps(data.controls, evals, data.risks) : []), [data, evals]);

  const run = useCallback(
    async (fn: () => Promise<unknown>, success?: string) => {
      try {
        await fn();
        if (success) pushToast('ok', success);
        return true;
      } catch (err) {
        if (err instanceof PermissionError) pushToast('error', `Not permitted. ${err.message}`);
        else if (err instanceof ValidationError) pushToast('error', err.message);
        else pushToast('error', err instanceof Error ? err.message : 'Something went wrong.');
        return false;
      }
    },
    [pushToast],
  );

  const value: AppState = {
    status,
    error,
    data,
    session,
    setSession,
    asOfOffset,
    setAsOfOffset,
    today,
    evals,
    frameworks,
    gaps,
    repo,
    revision,
    run,
    toasts,
    dismissToast: (id) => setToasts((t) => t.filter((x) => x.id !== id)),
    lastRemote,
  };

  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

function describe(msg: SyncMessage): string {
  const verbs: Record<string, string> = {
    'request.created': 'raised',
    'request.responded': 'responded to',
    'request.accepted': 'accepted',
    'request.returned': 'returned',
    'evidence.created': 'added',
    'evidence.refreshed': 'refreshed',
    'evidence.deleted': 'deleted',
    'file.attached': 'attached a file to',
    'file.removed': 'removed a file from',
    'test.recorded': 'recorded a test on',
    'comment.added': 'commented on',
    'risk.created': 'created',
    'risk.updated': 'updated',
    'control.edited': 'edited',
    'workspace.reset': 'reset the demo data',
    'log.tampered': 'tampered with log entry',
  };
  const verb = verbs[msg.action] ?? msg.action;
  return msg.action === 'workspace.reset' ? verb : `${verb} ${msg.target}`;
}

export function useApp(): AppState {
  const v = useContext(Ctx);
  if (!v) throw new Error('useApp must be used inside AppProvider');
  return v;
}

/** Same as useApp but asserts the dataset has loaded (pages render only after load). */
export function useData() {
  const app = useApp();
  if (!app.data) throw new Error('Data not loaded');
  return { ...app, data: app.data };
}
