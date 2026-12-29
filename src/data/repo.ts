import { addDays, isoToday } from '../domain/dates';
import { validateUpload, safeFileName } from '../domain/files';
import { nextEntry, verifyChain, hashEntry, type NewEntry, type VerifyResult } from '../domain/hashchain';
import { assertCan, PermissionError } from '../domain/permissions';
import { validateRisk } from '../domain/risk';
import type {
  ActivityEntry,
  AuditRequest,
  Comment,
  CommentTarget,
  Control,
  ControlTest,
  Evidence,
  EvidenceType,
  Risk,
  Session,
  StoredFileMeta,
  TestResult,
} from '../domain/types';
import type { ControlTowerDB } from './db';
import { person } from './people';
import { buildDataset, buildSeedLog } from './seed';

export interface ChangeEvent {
  action: string;
  target: string;
  actorName: string;
  role: string;
  detail: string;
}

export type Notify = (e: ChangeEvent) => void;

export class ValidationError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'ValidationError';
  }
}

class RetryCommit extends Error {}

export interface EvidenceInput {
  title: string;
  type: EvidenceType;
  controlIds: string[];
  collectedAt: string;
  refreshDays: number;
  expiresAt?: string;
  source: string;
  notes?: string;
}

export interface TestInput {
  procedure: string;
  sample: string;
  result: TestResult;
  exceptions?: string;
  testedAt: string;
}

export interface RequestInput {
  title: string;
  detail: string;
  controlId?: string;
  assigneeId: string;
  dueAt: string;
}

const ISO_DAY = /^\d{4}-\d{2}-\d{2}$/;

function nextId(existing: string[], prefix: string, width: number): string {
  let max = 0;
  for (const id of existing) {
    const n = Number(id.slice(prefix.length));
    if (Number.isFinite(n) && n > max) max = n;
  }
  return `${prefix}${String(max + 1).padStart(width, '0')}`;
}

/**
 * Data access layer. Every mutation:
 * 1. checks permission with the domain rules (assertCan), so a crafted call from the console is refused;
 * 2. writes the change and its hash-chained log entry in one IndexedDB transaction;
 * 3. notifies other tabs.
 */
export function createRepo(db: ControlTowerDB, notify: Notify = () => {}) {
  async function commit(
    session: Session | 'system',
    entry: Omit<NewEntry, 'ts' | 'actorId' | 'actorName' | 'role'>,
    mutate: () => Promise<void>,
  ) {
    const actorId = session === 'system' ? 'system' : session.personId;
    const actorName = session === 'system' ? 'System' : person(session.personId).name;
    const role = session === 'system' ? 'system' : session.role;
    for (let attempt = 0; attempt < 6; attempt++) {
      const last = await db.log.orderBy('seq').last();
      const built = await nextEntry(last, {
        ...entry,
        ts: new Date().toISOString(),
        actorId,
        actorName,
        role,
      });
      try {
        await db.transaction('rw', db.tables, async () => {
          const current = await db.log.orderBy('seq').last();
          if ((current?.seq ?? 0) !== (last?.seq ?? 0)) throw new RetryCommit();
          await mutate();
          await db.log.add(built);
        });
        notify({ action: entry.action, target: entry.target, actorName, role, detail: entry.detail });
        return built;
      } catch (err) {
        if (err instanceof RetryCommit || (err instanceof Error && err.name === 'ConstraintError')) continue;
        throw err;
      }
    }
    throw new Error('Could not write to the activity log after several attempts. Try again.');
  }

  async function controlsFor(ids: string[]): Promise<Control[]> {
    const found = await db.controls.bulkGet(ids);
    if (found.some((c) => !c)) throw new ValidationError('One or more linked controls do not exist.');
    return found as Control[];
  }

  async function mustGet<T>(p: Promise<T | undefined>, what: string): Promise<T> {
    const v = await p;
    if (!v) throw new ValidationError(`${what} not found.`);
    return v;
  }

  return {
    async isSeeded(): Promise<boolean> {
      return !!(await db.meta.get('seededAt'));
    },

    async seed(today: string = isoToday()): Promise<void> {
      const data = buildDataset(today);
      const log = await buildSeedLog(data, today);
      await db.transaction('rw', db.tables, async () => {
        if (await db.meta.get('seededAt')) return;
        await Promise.all(db.tables.map((t) => t.clear()));
        await db.controls.bulkAdd(data.controls);
        await db.evidence.bulkAdd(data.evidence);
        await db.tests.bulkAdd(data.tests);
        await db.risks.bulkAdd(data.risks);
        await db.requests.bulkAdd(data.requests);
        await db.comments.bulkAdd(data.comments);
        await db.decisions.bulkAdd(data.decisions);
        await db.log.bulkAdd(log);
        await db.meta.put({ key: 'seededAt', value: today });
      });
    },

    async reset(session: Session, today: string = isoToday()): Promise<void> {
      assertCan(session, { type: 'data.reset' });
      await db.transaction('rw', db.tables, async () => {
        await Promise.all(db.tables.map((t) => t.clear()));
      });
      await this.seed(today);
      await commit(
        session,
        {
          action: 'workspace.reset',
          target: 'Cedarline Health',
          detail: 'Demo data restored to the seeded state.',
        },
        async () => {},
      );
    },

    async addEvidence(session: Session, input: EvidenceInput): Promise<Evidence> {
      const controls = await controlsFor(input.controlIds);
      assertCan(session, { type: 'evidence.create', controls });
      if (!input.title.trim()) throw new ValidationError('Give the evidence a title.');
      if (!ISO_DAY.test(input.collectedAt)) throw new ValidationError('Collected date is required.');
      if (!(input.refreshDays >= 1 && input.refreshDays <= 730))
        throw new ValidationError('Refresh frequency must be between 1 and 730 days.');
      if (input.expiresAt && input.expiresAt <= input.collectedAt)
        throw new ValidationError('Expiry must be after the collected date.');
      const id = nextId(await db.evidence.toCollection().primaryKeys(), 'EV-', 4);
      const ev: Evidence = {
        id,
        title: input.title.trim(),
        type: input.type,
        controlIds: [...new Set(input.controlIds)],
        ownerId: session.personId,
        collectedAt: input.collectedAt,
        refreshDays: input.refreshDays,
        ...(input.expiresAt ? { expiresAt: input.expiresAt } : {}),
        source: input.source.trim() || 'Manual upload',
        ...(input.notes?.trim() ? { notes: input.notes.trim() } : {}),
        createdAt: new Date().toISOString(),
      };
      await commit(
        session,
        {
          action: 'evidence.created',
          target: id,
          detail: `${ev.title} linked to ${ev.controlIds.join(', ')}`,
        },
        async () => {
          await db.evidence.add(ev);
        },
      );
      return ev;
    },

    /** Records a fresh collection of an existing artefact (new collected date restarts its refresh clock). */
    async refreshEvidence(session: Session, id: string, collectedAt: string, note?: string): Promise<void> {
      const ev = await mustGet(db.evidence.get(id), 'Evidence');
      assertCan(session, {
        type: 'evidence.update',
        evidence: ev,
        controls: await controlsFor(ev.controlIds),
      });
      if (!ISO_DAY.test(collectedAt)) throw new ValidationError('Collected date is required.');
      if (collectedAt > addDays(isoToday(), 1))
        throw new ValidationError('Collected date cannot be in the future.');
      await commit(
        session,
        {
          action: 'evidence.refreshed',
          target: id,
          detail: `Collected ${collectedAt}${note ? `: ${note}` : ''}`,
        },
        async () => {
          await db.evidence.update(id, { collectedAt, ...(note ? { notes: note } : {}) });
        },
      );
    },

    async deleteEvidence(session: Session, id: string): Promise<void> {
      const ev = await mustGet(db.evidence.get(id), 'Evidence');
      assertCan(session, { type: 'evidence.delete', evidence: ev });
      await commit(session, { action: 'evidence.deleted', target: id, detail: ev.title }, async () => {
        await db.evidence.delete(id);
        await db.files.where('evidenceId').equals(id).delete();
        const reqs = await db.requests.toArray();
        for (const r of reqs)
          if (r.evidenceIds.includes(id))
            await db.requests.update(r.id, { evidenceIds: r.evidenceIds.filter((x) => x !== id) });
      });
    },

    async attachFile(session: Session, evidenceId: string, file: File): Promise<StoredFileMeta> {
      const ev = await mustGet(db.evidence.get(evidenceId), 'Evidence');
      assertCan(session, {
        type: 'evidence.update',
        evidence: ev,
        controls: await controlsFor(ev.controlIds),
      });
      let used = 0;
      await db.files.each((f) => (used += f.size));
      const check = validateUpload(file, used);
      if (!check.ok) throw new ValidationError(check.error);
      const ids = await db.files.toCollection().primaryKeys();
      const meta: StoredFileMeta = {
        id: nextId(ids, 'F-', 4),
        evidenceId,
        name: safeFileName(file.name),
        mime: check.mime,
        size: file.size,
        addedAt: new Date().toISOString(),
      };
      const data = new Blob([await file.arrayBuffer()], { type: check.mime });
      await commit(
        session,
        { action: 'file.attached', target: evidenceId, detail: `${meta.name} (${meta.size} bytes)` },
        async () => {
          await db.files.add({ ...meta, data });
        },
      );
      return meta;
    },

    async removeFile(session: Session, fileId: string): Promise<void> {
      const f = await mustGet(db.files.get(fileId), 'File');
      const ev = await mustGet(db.evidence.get(f.evidenceId), 'Evidence');
      assertCan(session, {
        type: 'evidence.update',
        evidence: ev,
        controls: await controlsFor(ev.controlIds),
      });
      await commit(session, { action: 'file.removed', target: f.evidenceId, detail: f.name }, async () => {
        await db.files.delete(fileId);
      });
    },

    async getFile(fileId: string) {
      return db.files.get(fileId);
    },

    async recordTest(session: Session, controlId: string, input: TestInput): Promise<ControlTest> {
      const control = await mustGet(db.controls.get(controlId), 'Control');
      assertCan(session, { type: 'test.record', control });
      if (!input.procedure.trim() || !input.sample.trim())
        throw new ValidationError('Procedure and sample are required.');
      if (!ISO_DAY.test(input.testedAt)) throw new ValidationError('Test date is required.');
      if (input.result !== 'pass' && !input.exceptions?.trim())
        throw new ValidationError('Describe the exceptions or failure so the owner can remediate.');
      const id = nextId(await db.tests.toCollection().primaryKeys(), 'T-', 4);
      const test: ControlTest = {
        id,
        controlId,
        procedure: input.procedure.trim(),
        sample: input.sample.trim(),
        result: input.result,
        ...(input.result !== 'pass' && input.exceptions ? { exceptions: input.exceptions.trim() } : {}),
        testerId: session.personId,
        testedAt: input.testedAt,
      };
      const label = { pass: 'Pass', exceptions: 'Pass with exceptions', fail: 'Fail' }[input.result];
      await commit(
        session,
        { action: 'test.recorded', target: controlId, detail: `${id}: ${label}` },
        async () => {
          await db.tests.add(test);
        },
      );
      return test;
    },

    async editControl(
      session: Session,
      id: string,
      patch: Partial<Pick<Control, 'ownerId' | 'testCadenceDays' | 'applicable' | 'naJustification'>>,
    ): Promise<void> {
      const control = await mustGet(db.controls.get(id), 'Control');
      assertCan(session, { type: 'control.edit', control });
      if (
        patch.applicable === false &&
        (patch.naJustification ?? control.naJustification ?? '').trim().length < 20
      )
        throw new ValidationError('Explain why the control is not applicable (at least 20 characters).');
      if (
        patch.testCadenceDays !== undefined &&
        !(patch.testCadenceDays >= 7 && patch.testCadenceDays <= 730)
      )
        throw new ValidationError('Test cadence must be between 7 and 730 days.');
      const changes = Object.entries(patch)
        .map(([k, v]) => `${k}=${String(v)}`)
        .join(', ');
      await commit(session, { action: 'control.edited', target: id, detail: changes }, async () => {
        await db.controls.update(id, patch);
      });
    },

    async saveRisk(session: Session, risk: Risk): Promise<void> {
      const existing = await db.risks.get(risk.id);
      assertCan(session, { type: 'risk.edit', risk: existing ?? undefined });
      const issues = validateRisk(risk);
      if (issues.length) throw new ValidationError(issues.map((i) => i.message).join(' '));
      await controlsFor(risk.controlIds);
      const isNew = !existing;
      const id = isNew ? nextId(await db.risks.toCollection().primaryKeys(), 'R-', 2) : risk.id;
      await commit(
        session,
        {
          action: isNew ? 'risk.created' : 'risk.updated',
          target: id,
          detail: `${risk.title} (inherent ${risk.inherent.likelihood}x${risk.inherent.impact}, target ${risk.residual.likelihood}x${risk.residual.impact}, ${risk.treatment})`,
        },
        async () => {
          await db.risks.put({ ...risk, id });
        },
      );
    },

    async createRequest(session: Session, input: RequestInput): Promise<AuditRequest> {
      assertCan(session, { type: 'request.create' });
      if (input.title.trim().length < 5) throw new ValidationError('Describe what you need in the title.');
      if (!ISO_DAY.test(input.dueAt)) throw new ValidationError('Due date is required.');
      if (!person(input.assigneeId).roles.includes('owner'))
        throw new ValidationError('Assign the request to a control owner.');
      if (input.controlId) await controlsFor([input.controlId]);
      const id = nextId(await db.requests.toCollection().primaryKeys(), 'PBC-', 3);
      const req: AuditRequest = {
        id,
        title: input.title.trim(),
        detail: input.detail.trim(),
        ...(input.controlId ? { controlId: input.controlId } : {}),
        requestedById: session.personId,
        assigneeId: input.assigneeId,
        createdAt: isoToday(),
        dueAt: input.dueAt,
        status: 'open',
        evidenceIds: [],
      };
      await commit(session, { action: 'request.created', target: id, detail: req.title }, async () => {
        await db.requests.add(req);
      });
      return req;
    },

    async respondRequest(
      session: Session,
      id: string,
      response: string,
      evidenceIds: string[],
    ): Promise<void> {
      const req = await mustGet(db.requests.get(id), 'Request');
      assertCan(session, { type: 'request.respond', request: req });
      if (!response.trim() && evidenceIds.length === 0)
        throw new ValidationError('Attach evidence or write a response.');
      const found = await db.evidence.bulkGet(evidenceIds);
      if (found.some((e) => !e)) throw new ValidationError('Selected evidence no longer exists.');
      await commit(
        session,
        {
          action: 'request.responded',
          target: id,
          detail: `${evidenceIds.length} evidence item(s) provided.`,
        },
        async () => {
          await db.requests.update(id, {
            status: 'responded',
            response: response.trim(),
            evidenceIds: [...new Set(evidenceIds)],
          });
        },
      );
    },

    async reviewRequest(
      session: Session,
      id: string,
      decision: 'accepted' | 'returned',
      note: string,
    ): Promise<void> {
      const req = await mustGet(db.requests.get(id), 'Request');
      assertCan(session, { type: 'request.review', request: req });
      if (decision === 'returned' && note.trim().length < 5)
        throw new ValidationError('Tell the owner what is missing.');
      const comment: Comment | null = note.trim()
        ? {
            id: nextId(await db.comments.toCollection().primaryKeys(), 'CM-', 3),
            targetType: 'request',
            targetId: id,
            authorId: session.personId,
            role: session.role,
            body: note.trim(),
            createdAt: new Date().toISOString(),
          }
        : null;
      await commit(
        session,
        {
          action: decision === 'accepted' ? 'request.accepted' : 'request.returned',
          target: id,
          detail: note.trim() || (decision === 'accepted' ? 'Response accepted.' : 'Returned.'),
        },
        async () => {
          await db.requests.update(id, { status: decision });
          if (comment) await db.comments.add(comment);
        },
      );
    },

    async addComment(
      session: Session,
      targetType: CommentTarget,
      targetId: string,
      body: string,
    ): Promise<void> {
      assertCan(session, { type: 'comment.create' });
      const text = body.trim();
      if (!text) throw new ValidationError('Write a comment first.');
      if (text.length > 2000) throw new ValidationError('Comments are limited to 2,000 characters.');
      const c: Comment = {
        id: nextId(await db.comments.toCollection().primaryKeys(), 'CM-', 3),
        targetType,
        targetId,
        authorId: session.personId,
        role: session.role,
        body: text,
        createdAt: new Date().toISOString(),
      };
      await commit(
        session,
        {
          action: 'comment.added',
          target: targetId,
          detail: text.length > 80 ? `${text.slice(0, 77)}...` : text,
        },
        async () => {
          await db.comments.add(c);
        },
      );
    },

    async verifyLog(): Promise<VerifyResult> {
      return verifyChain(await db.log.orderBy('seq').toArray());
    },

    /**
     * Demonstration only: rewrites a stored log entry directly in IndexedDB, bypassing the
     * append-only path, the way an attacker with database access would. "rehash" also recomputes
     * the entry's own hash to show that the next link still exposes it.
     */
    async tamperLog(session: Session, seq: number, mode: 'edit' | 'rehash'): Promise<void> {
      assertCan(session, { type: 'log.tamper' });
      const e = await mustGet(db.log.get(seq), 'Log entry');
      const forged: ActivityEntry = { ...e, detail: `${e.detail} [altered]` };
      if (mode === 'rehash') {
        const { hash: _old, ...fields } = forged;
        forged.hash = await hashEntry(fields);
      }
      await db.log.put(forged);
      notify({
        action: 'log.tampered',
        target: String(seq),
        actorName: person(session.personId).name,
        role: session.role,
        detail: 'Demo tamper',
      });
    },
  };
}

export type Repo = ReturnType<typeof createRepo>;
export { PermissionError };
