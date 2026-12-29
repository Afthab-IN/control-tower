import 'fake-indexeddb/auto';
import { beforeEach, describe, expect, it } from 'vitest';
import { evaluateAll, statusCounts } from '../domain/status';
import { evaluateFramework } from '../domain/readiness';
import { PermissionError } from '../domain/permissions';
import type { Session } from '../domain/types';
import { ControlTowerDB } from './db';
import { createRepo, ValidationError, type ChangeEvent } from './repo';
import { buildDataset } from './seed';

const TODAY = '2026-12-30';
const admin: Session = { role: 'admin', personId: 'p-renata' };
const auditor: Session = { role: 'auditor', personId: 'p-helen' };
const daniel: Session = { role: 'owner', personId: 'p-daniel' };
const ines: Session = { role: 'owner', personId: 'p-ines' };

let n = 0;
async function fresh() {
  const db = new ControlTowerDB(`ct-test-${++n}`);
  const events: ChangeEvent[] = [];
  const repo = createRepo(db, (e) => events.push(e));
  await repo.seed(TODAY);
  return { db, repo, events };
}

describe('seeded dataset', () => {
  it('is deterministic for the same day', () => {
    expect(JSON.stringify(buildDataset(TODAY))).toBe(JSON.stringify(buildDataset(TODAY)));
  });

  it('produces a realistic mix of control states', () => {
    const d = buildDataset(TODAY);
    const counts = statusCounts(
      evaluateAll({ controls: d.controls, evidence: d.evidence, tests: d.tests, today: TODAY }).values(),
    );
    expect(counts.implemented).toBeGreaterThan(40);
    expect(counts.partial).toBeGreaterThan(10);
    expect(counts.not_implemented).toBeGreaterThanOrEqual(3);
    expect(counts.not_applicable).toBe(1);
  });

  it('degrades readiness as time passes without new evidence', () => {
    const d = buildDataset(TODAY);
    const at = (day: string) =>
      evaluateFramework(
        'soc2',
        d.controls,
        evaluateAll({ controls: d.controls, evidence: d.evidence, tests: d.tests, today: day }),
        d.decisions,
      ).score!;
    expect(at('2027-03-30')).toBeLessThan(at(TODAY));
  });
});

describe('repository', () => {
  let ctx: Awaited<ReturnType<typeof fresh>>;
  beforeEach(async () => {
    ctx = await fresh();
  });

  it('seeds a verifiable hash chain', async () => {
    const r = await ctx.repo.verifyLog();
    expect(r.ok).toBe(true);
  });

  it('refuses writes that the role does not allow, even when called directly', async () => {
    await expect(
      ctx.repo.addEvidence(auditor, {
        title: 'x',
        type: 'config',
        controlIds: ['CL-AC-01'],
        collectedAt: TODAY,
        refreshDays: 90,
        source: '',
      }),
    ).rejects.toBeInstanceOf(PermissionError);
    // Ines does not own CL-AC-01 (Daniel does)
    await expect(
      ctx.repo.addEvidence(ines, {
        title: 'x',
        type: 'config',
        controlIds: ['CL-AC-01'],
        collectedAt: TODAY,
        refreshDays: 90,
        source: '',
      }),
    ).rejects.toThrow(/controls they own/);
    await expect(ctx.repo.reset(auditor, TODAY)).rejects.toBeInstanceOf(PermissionError);
    // Segregation of duties: Renata owns CL-GV-01
    await expect(
      ctx.repo.recordTest(admin, 'CL-GV-01', {
        procedure: 'Inspect',
        sample: '1',
        result: 'pass',
        testedAt: TODAY,
      }),
    ).rejects.toThrow(/Segregation of duties/);
    // Nothing was written to the log by refused calls
    expect((await ctx.repo.verifyLog()).ok).toBe(true);
    expect(ctx.events).toHaveLength(0);
  });

  it('adds evidence, logs it in the chain and notifies other tabs', async () => {
    const before = await ctx.db.log.count();
    const ev = await ctx.repo.addEvidence(daniel, {
      title: 'Conditional access export',
      type: 'config',
      controlIds: ['CL-AC-05'],
      collectedAt: TODAY,
      refreshDays: 90,
      source: 'Identity provider',
    });
    expect(ev.id).toMatch(/^EV-\d{4}$/);
    expect(ev.ownerId).toBe('p-daniel');
    expect(await ctx.db.log.count()).toBe(before + 1);
    expect(ctx.events[0]).toMatchObject({
      action: 'evidence.created',
      target: ev.id,
      actorName: 'Daniel Osei',
    });
    expect((await ctx.repo.verifyLog()).ok).toBe(true);
  });

  it('refreshing expired evidence and re-testing moves a control to Implemented', async () => {
    const load = async () => {
      const [controls, evidence, tests] = await Promise.all([
        ctx.db.controls.toArray(),
        ctx.db.evidence.toArray(),
        ctx.db.tests.toArray(),
      ]);
      return evaluateAll({ controls, evidence, tests, today: TODAY }).get('CL-AC-03')!;
    };
    expect((await load()).status).toBe('partial');
    const evs = await ctx.db.evidence.filter((e) => e.controlIds.includes('CL-AC-03')).toArray();
    const marcus: Session = { role: 'owner', personId: 'p-marcus' };
    for (const e of evs) await ctx.repo.refreshEvidence(marcus, e.id, TODAY);
    expect((await load()).status).toBe('implemented');
  });

  it('validates input before writing', async () => {
    await expect(
      ctx.repo.recordTest(admin, 'CL-AC-01', {
        procedure: 'Inspect',
        sample: '1',
        result: 'fail',
        testedAt: TODAY,
      }),
    ).rejects.toBeInstanceOf(ValidationError);
    const r = (await ctx.db.risks.get('R-01'))!;
    await expect(
      ctx.repo.saveRisk(admin, {
        ...r,
        residual: { likelihood: 5, impact: 5 },
        inherent: { likelihood: 2, impact: 2 },
      }),
    ).rejects.toBeInstanceOf(ValidationError);
  });

  it('runs the PBC workflow: auditor raises, owner responds, auditor accepts', async () => {
    const req = await ctx.repo.createRequest(auditor, {
      title: 'Population of new hires',
      detail: 'With access grant dates',
      controlId: 'CL-AC-02',
      assigneeId: 'p-ines',
      dueAt: '2027-01-10',
    });
    await expect(ctx.repo.respondRequest(daniel, req.id, 'not mine', [])).rejects.toBeInstanceOf(
      PermissionError,
    );
    await expect(ctx.repo.reviewRequest(auditor, req.id, 'accepted', '')).rejects.toThrow(
      /Only responded requests/,
    );
    const evId = (await ctx.db.evidence.filter((e) => e.controlIds.includes('CL-AC-02')).first())!.id;
    await ctx.repo.respondRequest(ines, req.id, 'Attached.', [evId]);
    await expect(ctx.repo.reviewRequest(admin, req.id, 'accepted', '')).rejects.toThrow(/External Auditor/);
    await ctx.repo.reviewRequest(auditor, req.id, 'accepted', 'Thanks');
    expect((await ctx.db.requests.get(req.id))!.status).toBe('accepted');
    expect((await ctx.repo.verifyLog()).ok).toBe(true);
  });

  it('stores attachments within the size cap and rejects others', async () => {
    const evId = (await ctx.db.evidence.filter((e) => e.controlIds.includes('CL-AC-05')).first())!.id;
    const ok = new File(['hello'], 'export.txt', { type: 'text/plain' });
    const meta = await ctx.repo.attachFile(daniel, evId, ok);
    expect(meta.size).toBe(5);
    const stored = await ctx.repo.getFile(meta.id);
    expect(stored?.name).toBe('export.txt');
    const exe = new File(['MZ'], 'tool.exe', { type: 'application/x-msdownload' });
    await expect(ctx.repo.attachFile(daniel, evId, exe)).rejects.toBeInstanceOf(ValidationError);
    await expect(ctx.repo.attachFile(auditor, evId, ok)).rejects.toBeInstanceOf(PermissionError);
  });

  it('detects tampering made directly in the database', async () => {
    await ctx.repo.tamperLog(admin, 3, 'edit');
    const r = await ctx.repo.verifyLog();
    expect(r.ok).toBe(false);
    if (!r.ok) {
      expect(r.seq).toBe(3);
      expect(r.kind).toBe('content_modified');
    }
    await ctx.repo.reset(admin, TODAY);
    expect((await ctx.repo.verifyLog()).ok).toBe(true);
  });

  it('detects a re-hashed forgery at the following entry', async () => {
    await ctx.repo.tamperLog(admin, 5, 'rehash');
    const r = await ctx.repo.verifyLog();
    expect(r.ok).toBe(false);
    if (!r.ok) {
      expect(r.seq).toBe(6);
      expect(r.kind).toBe('broken_link');
    }
  });
});
