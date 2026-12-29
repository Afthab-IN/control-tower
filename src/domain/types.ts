/**
 * Core domain types for Control Tower.
 * Everything here is plain data so it can live in IndexedDB and be unit tested without a browser.
 */

export type FrameworkId = 'hipaa' | 'soc2' | 'iso27001' | 'csf';

export const FRAMEWORK_IDS: readonly FrameworkId[] = ['soc2', 'hipaa', 'iso27001', 'csf'] as const;

/** A single citable requirement inside a framework (a HIPAA implementation specification, a SOC 2 criterion, an Annex A control, a CSF category). */
export interface Requirement {
  /** Canonical citation, for example "164.312(a)(2)(iv)", "CC6.1", "A.8.24", "PR.AA". */
  id: string;
  framework: FrameworkId;
  title: string;
  /** Grouping used for drill-down: HIPAA standard, SOC 2 series, Annex A theme, CSF function. */
  group: string;
  /** HIPAA only: Required or Addressable implementation specification (45 CFR 164.306(d)). */
  hipaa?: 'R' | 'A';
  /** HIPAA only: the parent standard citation and title. */
  standard?: string;
  /** Set when the requirement is out of scope (HIPAA scoping or ISO Statement of Applicability exclusion). */
  notApplicable?: string;
}

export type ControlStatus = 'implemented' | 'partial' | 'not_implemented' | 'not_applicable';

export type TestResult = 'pass' | 'exceptions' | 'fail';

export type EvidenceType = 'screenshot' | 'config' | 'policy' | 'log' | 'ticket';

export type Role = 'admin' | 'owner' | 'auditor';

export interface Person {
  id: string;
  name: string;
  title: string;
  department: string;
  /** Which roles this person can act as in the demo. */
  roles: Role[];
  email: string;
}

export interface ControlMappings {
  hipaa: string[];
  soc2: string[];
  iso27001: string[];
  csf: string[];
}

export interface Control {
  id: string;
  domain: string;
  title: string;
  statement: string;
  ownerId: string;
  /** How often the control must be re-tested, in days. */
  testCadenceDays: number;
  applicable: boolean;
  naJustification?: string;
  mappings: ControlMappings;
}

export interface Evidence {
  id: string;
  title: string;
  type: EvidenceType;
  controlIds: string[];
  ownerId: string;
  /** ISO date (yyyy-mm-dd) the artefact was collected. */
  collectedAt: string;
  /** Days until the artefact must be refreshed. */
  refreshDays: number;
  /** Optional hard expiry (ISO date). Defaults to refresh date plus the grace period. */
  expiresAt?: string;
  source: string;
  notes?: string;
  createdAt: string;
}

export interface ControlTest {
  id: string;
  controlId: string;
  procedure: string;
  sample: string;
  result: TestResult;
  exceptions?: string;
  testerId: string;
  testedAt: string;
}

export type Treatment = 'mitigate' | 'accept' | 'transfer' | 'avoid';

export interface Rating {
  likelihood: number;
  impact: number;
}

export interface Risk {
  id: string;
  title: string;
  description: string;
  category: string;
  ownerId: string;
  inherent: Rating;
  /** Target residual rating once linked controls operate as designed. */
  residual: Rating;
  treatment: Treatment;
  treatmentPlan: string;
  reviewAt: string;
  controlIds: string[];
}

export type RequestStatus = 'open' | 'responded' | 'accepted' | 'returned';

/** A "provided by client" request raised by the external auditor. */
export interface AuditRequest {
  id: string;
  title: string;
  detail: string;
  controlId?: string;
  requestedById: string;
  assigneeId: string;
  createdAt: string;
  dueAt: string;
  status: RequestStatus;
  evidenceIds: string[];
  response?: string;
}

export type CommentTarget = 'control' | 'request' | 'risk';

export interface Comment {
  id: string;
  targetType: CommentTarget;
  targetId: string;
  authorId: string;
  role: Role;
  body: string;
  createdAt: string;
}

/** HIPAA allows an addressable specification to be met by an equivalent alternative measure, if documented (164.306(d)(3)). */
export interface AddressableDecision {
  citation: string;
  approach: 'alternative' | 'not_reasonable';
  rationale: string;
  decidedById: string;
  decidedAt: string;
}

export interface ActivityFields {
  seq: number;
  ts: string;
  actorId: string;
  actorName: string;
  role: Role | 'system';
  action: string;
  target: string;
  detail: string;
  prevHash: string;
}

export interface ActivityEntry extends ActivityFields {
  hash: string;
}

export interface StoredFile {
  id: string;
  evidenceId: string;
  name: string;
  mime: string;
  size: number;
  addedAt: string;
  data: Blob;
}

export type StoredFileMeta = Omit<StoredFile, 'data'>;

export interface Session {
  role: Role;
  personId: string;
}
