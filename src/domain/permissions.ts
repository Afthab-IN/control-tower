import type { AuditRequest, Control, Evidence, Risk, Role, Session } from './types';

/**
 * Permission model. Every write in the data layer calls `assertCan` first, so hiding a button is
 * only a convenience: a request that bypasses the UI is still refused.
 *
 * Compliance Admin: runs the program. Edits controls and risks, records tests (but never on a
 * control they own: segregation of duties), manages all evidence, raises and responds to requests.
 * Control Owner: maintains evidence for the controls they own and answers requests assigned to them.
 * External Auditor: read-only on program data. May raise PBC requests, comment, and accept or return
 * responses. Independence rule: only the auditor can accept a response.
 */
export type Action =
  | { type: 'control.edit'; control: Control }
  | { type: 'evidence.create'; controls: Control[] }
  | { type: 'evidence.update'; evidence: Evidence; controls: Control[] }
  | { type: 'evidence.delete'; evidence: Evidence }
  | { type: 'test.record'; control: Control }
  | { type: 'risk.edit'; risk?: Risk }
  | { type: 'request.create' }
  | { type: 'request.respond'; request: AuditRequest }
  | { type: 'request.review'; request: AuditRequest }
  | { type: 'comment.create' }
  | { type: 'decision.edit' }
  | { type: 'data.reset' }
  | { type: 'log.tamper' };

export interface Decision {
  allowed: boolean;
  reason?: string;
}

const ok: Decision = { allowed: true };
const deny = (reason: string): Decision => ({ allowed: false, reason });

export const ROLE_LABEL: Record<Role, string> = {
  admin: 'Compliance Admin',
  owner: 'Control Owner',
  auditor: 'External Auditor',
};

export function can(session: Session, action: Action): Decision {
  const { role, personId } = session;
  switch (action.type) {
    case 'control.edit':
      return role === 'admin' ? ok : deny('Only a Compliance Admin can edit control definitions.');

    case 'evidence.create':
      if (role === 'auditor') return deny('Auditors cannot add evidence; raise a request instead.');
      if (action.controls.length === 0) return deny('Evidence must be linked to at least one control.');
      if (role === 'owner' && action.controls.some((c) => c.ownerId !== personId))
        return deny('Control Owners can only add evidence to controls they own.');
      return ok;

    case 'evidence.update':
      if (role === 'admin') return ok;
      if (role === 'auditor') return deny('Auditors have read-only access to evidence.');
      if (action.evidence.ownerId === personId) return ok;
      if (action.controls.some((c) => c.ownerId === personId)) return ok;
      return deny('Control Owners can only update evidence they own or that supports their controls.');

    case 'evidence.delete':
      return role === 'admin' ? ok : deny('Only a Compliance Admin can delete evidence.');

    case 'test.record':
      if (role !== 'admin') return deny('Only a Compliance Admin can record control tests.');
      if (action.control.ownerId === personId)
        return deny('Segregation of duties: you cannot test a control you own.');
      if (!action.control.applicable) return deny('This control is not applicable.');
      return ok;

    case 'risk.edit':
      if (role === 'admin') return ok;
      if (role === 'owner' && action.risk && action.risk.ownerId === personId) return ok;
      return deny('Only a Compliance Admin or the risk owner can change a risk.');

    case 'request.create':
      return role === 'owner' ? deny('Control Owners respond to requests; they do not raise them.') : ok;

    case 'request.respond':
      if (role === 'auditor') return deny('Auditors cannot respond to their own requests.');
      if (action.request.status === 'accepted') return deny('This request is already accepted and closed.');
      if (role === 'owner' && action.request.assigneeId !== personId)
        return deny('Only the assigned owner can respond to this request.');
      return ok;

    case 'request.review':
      if (role !== 'auditor') return deny('Only the External Auditor can accept or return a response.');
      if (action.request.status !== 'responded') return deny('Only responded requests can be reviewed.');
      return ok;

    case 'comment.create':
      return ok;

    case 'decision.edit':
      return role === 'admin' ? ok : deny('Only a Compliance Admin can record HIPAA addressable decisions.');

    case 'data.reset':
      return role === 'admin' ? ok : deny('Only a Compliance Admin can reset demo data.');

    case 'log.tamper':
      return role === 'admin' ? ok : deny('Only a Compliance Admin can run the tamper demonstration.');
  }
}

export class PermissionError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'PermissionError';
  }
}

export function assertCan(session: Session, action: Action): void {
  const d = can(session, action);
  if (!d.allowed) throw new PermissionError(d.reason ?? 'Not allowed.');
}
