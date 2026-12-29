import { describe, expect, it } from 'vitest';
import { assertCan, can, PermissionError } from './permissions';
import type { AuditRequest, Session } from './types';
import { control, evidence } from './fixtures.test-helpers';

const admin: Session = { role: 'admin', personId: 'p-admin' };
const owner: Session = { role: 'owner', personId: 'p-owner' };
const otherOwner: Session = { role: 'owner', personId: 'p-other' };
const auditor: Session = { role: 'auditor', personId: 'p-aud' };

const mine = control({ ownerId: 'p-owner' });
const theirs = control({ id: 'CL-T-02', ownerId: 'p-other' });
const request = (over: Partial<AuditRequest> = {}): AuditRequest => ({
  id: 'PBC-1',
  title: 't',
  detail: 'd',
  requestedById: 'p-aud',
  assigneeId: 'p-owner',
  createdAt: '2026-12-01',
  dueAt: '2026-12-15',
  status: 'open',
  evidenceIds: [],
  ...over,
});

describe('evidence permissions', () => {
  it('lets owners add evidence only to controls they own', () => {
    expect(can(owner, { type: 'evidence.create', controls: [mine] }).allowed).toBe(true);
    expect(can(owner, { type: 'evidence.create', controls: [mine, theirs] }).allowed).toBe(false);
    expect(can(admin, { type: 'evidence.create', controls: [theirs] }).allowed).toBe(true);
  });

  it('keeps the auditor read-only on evidence', () => {
    expect(can(auditor, { type: 'evidence.create', controls: [mine] }).allowed).toBe(false);
    expect(can(auditor, { type: 'evidence.update', evidence: evidence(), controls: [mine] }).allowed).toBe(
      false,
    );
    expect(can(auditor, { type: 'evidence.delete', evidence: evidence() }).allowed).toBe(false);
  });

  it('requires at least one linked control', () => {
    expect(can(admin, { type: 'evidence.create', controls: [] }).allowed).toBe(false);
  });

  it('allows an owner to update evidence they own or that supports their control', () => {
    expect(
      can(owner, { type: 'evidence.update', evidence: evidence({ ownerId: 'p-owner' }), controls: [theirs] })
        .allowed,
    ).toBe(true);
    expect(
      can(owner, { type: 'evidence.update', evidence: evidence({ ownerId: 'x' }), controls: [mine] }).allowed,
    ).toBe(true);
    expect(
      can(otherOwner, { type: 'evidence.update', evidence: evidence({ ownerId: 'x' }), controls: [mine] })
        .allowed,
    ).toBe(false);
  });

  it('reserves deletion for the admin', () => {
    expect(can(owner, { type: 'evidence.delete', evidence: evidence({ ownerId: 'p-owner' }) }).allowed).toBe(
      false,
    );
    expect(can(admin, { type: 'evidence.delete', evidence: evidence() }).allowed).toBe(true);
  });
});

describe('testing and segregation of duties', () => {
  it('only admins record tests, and never on a control they own', () => {
    expect(can(owner, { type: 'test.record', control: mine }).allowed).toBe(false);
    expect(can(admin, { type: 'test.record', control: mine }).allowed).toBe(true);
    const adminsOwn = control({ ownerId: 'p-admin' });
    const d = can(admin, { type: 'test.record', control: adminsOwn });
    expect(d.allowed).toBe(false);
    expect(d.reason).toMatch(/Segregation of duties/);
  });

  it('refuses tests on not-applicable controls', () => {
    expect(can(admin, { type: 'test.record', control: control({ applicable: false }) }).allowed).toBe(false);
  });
});

describe('audit request workflow', () => {
  it('lets auditors and admins raise requests but not owners', () => {
    expect(can(auditor, { type: 'request.create' }).allowed).toBe(true);
    expect(can(admin, { type: 'request.create' }).allowed).toBe(true);
    expect(can(owner, { type: 'request.create' }).allowed).toBe(false);
  });

  it('lets only the assignee (or admin) respond', () => {
    expect(can(owner, { type: 'request.respond', request: request() }).allowed).toBe(true);
    expect(can(otherOwner, { type: 'request.respond', request: request() }).allowed).toBe(false);
    expect(can(admin, { type: 'request.respond', request: request() }).allowed).toBe(true);
    expect(can(auditor, { type: 'request.respond', request: request() }).allowed).toBe(false);
  });

  it('closes accepted requests to further responses', () => {
    expect(can(owner, { type: 'request.respond', request: request({ status: 'accepted' }) }).allowed).toBe(
      false,
    );
  });

  it('lets only the auditor accept or return, and only after a response', () => {
    expect(can(auditor, { type: 'request.review', request: request({ status: 'responded' }) }).allowed).toBe(
      true,
    );
    expect(can(auditor, { type: 'request.review', request: request({ status: 'open' }) }).allowed).toBe(
      false,
    );
    expect(can(admin, { type: 'request.review', request: request({ status: 'responded' }) }).allowed).toBe(
      false,
    );
  });
});

describe('other actions', () => {
  it('lets everyone comment, but only admins reset data, edit controls or tamper', () => {
    for (const s of [admin, owner, auditor]) expect(can(s, { type: 'comment.create' }).allowed).toBe(true);
    for (const t of ['data.reset', 'log.tamper', 'decision.edit'] as const) {
      expect(can(admin, { type: t }).allowed).toBe(true);
      expect(can(owner, { type: t }).allowed).toBe(false);
      expect(can(auditor, { type: t }).allowed).toBe(false);
    }
    expect(can(owner, { type: 'control.edit', control: mine }).allowed).toBe(false);
  });

  it('lets a risk owner edit their own risk only', () => {
    const r = { id: 'R', ownerId: 'p-owner' } as Parameters<typeof can>[1] extends infer A
      ? A extends { type: 'risk.edit'; risk?: infer R }
        ? R
        : never
      : never;
    expect(can(owner, { type: 'risk.edit', risk: r }).allowed).toBe(true);
    expect(can(otherOwner, { type: 'risk.edit', risk: r }).allowed).toBe(false);
    expect(can(auditor, { type: 'risk.edit', risk: r }).allowed).toBe(false);
  });

  it('assertCan throws a PermissionError with the reason', () => {
    expect(() => assertCan(auditor, { type: 'data.reset' })).toThrow(PermissionError);
    expect(() => assertCan(auditor, { type: 'data.reset' })).toThrow(/Only a Compliance Admin/);
    expect(() => assertCan(admin, { type: 'data.reset' })).not.toThrow();
  });
});
