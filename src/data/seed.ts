import { addDays } from '../domain/dates';
import { nextEntry } from '../domain/hashchain';
import { intBetween, mulberry32 } from '../domain/prng';
import type {
  ActivityEntry,
  AddressableDecision,
  AuditRequest,
  Comment,
  Control,
  ControlTest,
  Evidence,
  Risk,
} from '../domain/types';
import { CONTROL_DEFS, type ControlDef } from './controls';
import { person } from './people';

export interface Dataset {
  controls: Control[];
  evidence: Evidence[];
  tests: ControlTest[];
  risks: Risk[];
  requests: AuditRequest[];
  comments: Comment[];
  decisions: AddressableDecision[];
  log: ActivityEntry[];
}

export const SEED = 20261230;

function controlFrom(def: ControlDef): Control {
  return {
    id: def.id,
    domain: def.id.split('-')[1] ?? '',
    title: def.t,
    statement: def.s,
    ownerId: def.o,
    testCadenceDays: def.cad,
    applicable: !def.na,
    ...(def.na ? { naJustification: def.na } : {}),
    mappings: { hipaa: def.h, soc2: def.soc, iso27001: def.iso, csf: def.csf },
  };
}

/** Extra links so one artefact visibly supports several controls. */
const CROSS_LINKS: Record<string, string[]> = {
  'Disk encryption compliance report': ['CL-EP-06'],
  'Incident response plan v4.2': ['CL-IR-03'],
  'Directory account export': ['CL-AC-07'],
};

/**
 * Builds the deterministic demo dataset relative to `today`, so the demo always looks current:
 * dates are offsets from the first visit, and the offsets come from a seeded PRNG.
 */
export function buildDataset(today: string): Omit<Dataset, 'log'> {
  const rand = mulberry32(SEED);
  const controls = CONTROL_DEFS.map(controlFrom);
  const evidence: Evidence[] = [];
  const tests: ControlTest[] = [];
  let evN = 0;
  let tN = 0;
  const evId = () => `EV-${String(++evN).padStart(4, '0')}`;
  const tId = () => `T-${String(++tN).padStart(4, '0')}`;

  for (const def of CONTROL_DEFS) {
    if (def.na) continue;
    const sc = def.sc ?? 'ok';
    if (sc !== 'noevidence') {
      def.ev.forEach(([title, type, source, refreshDays], i) => {
        const R = refreshDays;
        const freshAge = () => intBetween(rand, 1, Math.max(1, Math.min(Math.floor(R * 0.75), R - 15)));
        let age = freshAge();
        if (i === 0) {
          if (sc === 'due') age = R - intBetween(rand, 3, 12);
          if (sc === 'stale') age = R + intBetween(rand, 4, 22);
          if (sc === 'expired') age = R + 30 + intBetween(rand, 3, 40);
        }
        if (sc === 'allexpired') age = R + 30 + intBetween(rand, 10, 60);
        const collectedAt = addDays(today, -age);
        evidence.push({
          id: evId(),
          title,
          type,
          controlIds: [def.id, ...(CROSS_LINKS[title] ?? [])],
          ownerId: def.o,
          collectedAt,
          refreshDays: R,
          source,
          createdAt: collectedAt,
        });
      });
    }

    if (sc === 'notest' || sc === 'noevidence') continue;
    const tester = def.o === 'p-renata' || rand() < 0.2 ? 'p-owen' : 'p-renata';
    const cad = def.cad;
    const latestAge =
      sc === 'oldtest' || sc === 'allexpired'
        ? cad + intBetween(rand, 10, 60)
        : intBetween(rand, 5, Math.max(6, Math.min(cad - 20, 150)));
    const latestDate = addDays(today, -latestAge);
    // One prior cycle of history so the test log reads as a real program.
    tests.push({
      id: tId(),
      controlId: def.id,
      procedure: def.tp,
      sample: def.ts,
      result: 'pass',
      testerId: tester,
      testedAt: addDays(latestDate, -cad + intBetween(rand, -10, 10)),
    });
    const result: ControlTest['result'] =
      sc === 'fail' ? 'fail' : sc === 'exceptions' ? 'exceptions' : 'pass';
    tests.push({
      id: tId(),
      controlId: def.id,
      procedure: def.tp,
      sample: def.ts,
      result,
      ...(def.exc && result !== 'pass' ? { exceptions: def.exc } : {}),
      testerId: tester,
      testedAt: latestDate,
    });
  }

  const d = (offset: number) => addDays(today, offset);

  const risks: Risk[] = [
    {
      id: 'R-01',
      title: 'Ransomware encrypts practice management and file servers',
      description:
        'A ransomware intrusion through phishing or an unpatched system encrypts on-premises servers and halts scheduling and billing.',
      category: 'Operational resilience',
      ownerId: 'p-marcus',
      inherent: { likelihood: 4, impact: 5 },
      residual: { likelihood: 2, impact: 4 },
      treatment: 'mitigate',
      treatmentPlan: 'EDR on all hosts, immutable backups, quarterly restore tests, MFA everywhere.',
      reviewAt: d(34),
      controlIds: ['CL-EP-02', 'CL-BC-01', 'CL-BC-02', 'CL-BC-03', 'CL-EP-03', 'CL-AC-05'],
    },
    {
      id: 'R-02',
      title: 'Email account takeover exposes PHI',
      description:
        'A credential phishing email leads to mailbox compromise and access to PHI in mail and shared files.',
      category: 'Identity',
      ownerId: 'p-daniel',
      inherent: { likelihood: 5, impact: 4 },
      residual: { likelihood: 2, impact: 3 },
      treatment: 'mitigate',
      treatmentPlan: 'Phishing-resistant MFA rollout, monthly simulations, email filtering and DMARC reject.',
      reviewAt: d(61),
      controlIds: ['CL-AC-05', 'CL-HR-04', 'CL-EP-07', 'CL-HR-03'],
    },
    {
      id: 'R-03',
      title: 'Former workforce member keeps EHR access',
      description:
        'Accounts of departed staff are not disabled promptly and are used to view patient records.',
      category: 'Identity',
      ownerId: 'p-ines',
      inherent: { likelihood: 3, impact: 4 },
      residual: { likelihood: 1, impact: 3 },
      treatment: 'mitigate',
      treatmentPlan: 'HR-to-IT leaver automation and quarterly access reviews.',
      reviewAt: d(-6),
      controlIds: ['CL-HR-07', 'CL-AC-03', 'CL-AC-02'],
    },
    {
      id: 'R-04',
      title: 'Lost or stolen laptop with PHI',
      description: 'A laptop used by the remote revenue-cycle team or a clinician is lost while holding PHI.',
      category: 'Endpoint',
      ownerId: 'p-ines',
      inherent: { likelihood: 3, impact: 4 },
      residual: { likelihood: 1, impact: 2 },
      treatment: 'mitigate',
      treatmentPlan: 'Enforced full-disk encryption and remote wipe through MDM.',
      reviewAt: d(88),
      controlIds: ['CL-CR-01', 'CL-EP-06', 'CL-AM-01'],
    },
    {
      id: 'R-05',
      title: 'Billing vendor breach exposes patient financial data',
      description:
        'Northgate Billing Services, which processes claims, suffers a breach involving Cedarline patients.',
      category: 'Third party',
      ownerId: 'p-jonah',
      inherent: { likelihood: 3, impact: 5 },
      residual: { likelihood: 2, impact: 3 },
      treatment: 'transfer',
      treatmentPlan:
        'BAA with breach cost indemnity and cyber insurance policy with third-party breach coverage; annual SOC 2 review of the vendor.',
      reviewAt: d(21),
      controlIds: ['CL-VM-01', 'CL-VM-03'],
    },
    {
      id: 'R-06',
      title: 'EHR vendor outage halts clinical operations',
      description: 'ChartWell EHR is unavailable for a full clinic day across all nine locations.',
      category: 'Operational resilience',
      ownerId: 'p-celeste',
      inherent: { likelihood: 3, impact: 4 },
      residual: { likelihood: 3, impact: 2 },
      treatment: 'mitigate',
      treatmentPlan: 'Downtime kits with read-only snapshots at every clinic; vendor SLA credits.',
      reviewAt: d(112),
      controlIds: ['CL-BC-04', 'CL-BC-03'],
    },
    {
      id: 'R-07',
      title: 'Workforce snooping in patient records',
      description:
        'Staff view records of co-workers, family members or local public figures without a treatment need.',
      category: 'Privacy',
      ownerId: 'p-renata',
      inherent: { likelihood: 4, impact: 3 },
      residual: { likelihood: 2, impact: 2 },
      treatment: 'mitigate',
      treatmentPlan: 'Weekly access audits, minimum necessary roles and consistent sanctions.',
      reviewAt: d(47),
      controlIds: ['CL-LM-02', 'CL-AC-04', 'CL-HR-05', 'CL-HR-03'],
    },
    {
      id: 'R-08',
      title: 'Vendor-locked imaging workstation exploited',
      description:
        'An imaging workstation that cannot be patched until the vendor certifies updates is exploited from the clinic network.',
      category: 'Endpoint',
      ownerId: 'p-daniel',
      inherent: { likelihood: 3, impact: 4 },
      residual: { likelihood: 2, impact: 3 },
      treatment: 'mitigate',
      treatmentPlan: 'Isolate on the medical device VLAN, EDR in monitor mode, track vendor certification.',
      reviewAt: d(9),
      controlIds: ['CL-EP-03', 'CL-NS-02', 'CL-EP-02'],
    },
    {
      id: 'R-09',
      title: 'PHI visible from waiting rooms',
      description: 'Patients in waiting areas can read schedules or charts on front desk monitors.',
      category: 'Privacy',
      ownerId: 'p-samuel',
      inherent: { likelihood: 4, impact: 2 },
      residual: { likelihood: 2, impact: 1 },
      treatment: 'mitigate',
      treatmentPlan: 'Privacy filters, monitor placement standard and walkthroughs.',
      reviewAt: d(14),
      controlIds: ['CL-EP-05'],
    },
    {
      id: 'R-10',
      title: 'Misdirected fax or email containing PHI',
      description: 'Referral or lab documents are faxed or emailed to the wrong recipient.',
      category: 'Privacy',
      ownerId: 'p-renata',
      inherent: { likelihood: 3, impact: 3 },
      residual: { likelihood: 2, impact: 2 },
      treatment: 'mitigate',
      treatmentPlan: 'Approved transfer channels, DLP with forced encryption, training on verification.',
      reviewAt: d(73),
      controlIds: ['CL-DP-03', 'CL-DP-01', 'CL-HR-03'],
    },
    {
      id: 'R-11',
      title: 'Legacy dial-up lab results link',
      description:
        'A legacy modem link from Pinecrest Labs delivered results to an unmanaged PC at the Durham clinic.',
      category: 'Third party',
      ownerId: 'p-marcus',
      inherent: { likelihood: 3, impact: 3 },
      residual: { likelihood: 1, impact: 1 },
      treatment: 'avoid',
      treatmentPlan:
        'Modem link retired; lab results now arrive only through the HL7 interface. Old PC wiped and destroyed.',
      reviewAt: d(150),
      controlIds: ['CL-VM-04'],
    },
    {
      id: 'R-12',
      title: 'Clinic loses internet during clinic hours',
      description: 'A carrier outage at a single clinic blocks EHR and phone access for several hours.',
      category: 'Operational resilience',
      ownerId: 'p-samuel',
      inherent: { likelihood: 3, impact: 3 },
      residual: { likelihood: 3, impact: 2 },
      treatment: 'accept',
      treatmentPlan:
        'Accepted by the Compliance Committee: LTE failover covers 7 of 9 clinics; Boone and Spartanburg use downtime procedures until their lease renewals.',
      reviewAt: d(-19),
      controlIds: ['CL-BC-03', 'CL-BC-04'],
    },
    {
      id: 'R-13',
      title: 'Insider fraud in billing adjustments',
      description: 'A billing user posts and approves write-offs or refunds to divert funds.',
      category: 'Fraud',
      ownerId: 'p-jonah',
      inherent: { likelihood: 2, impact: 4 },
      residual: { likelihood: 1, impact: 3 },
      treatment: 'mitigate',
      treatmentPlan: 'Role separation in the billing platform and monthly adjustment review by Finance.',
      reviewAt: d(96),
      controlIds: ['CL-AC-04', 'CL-RM-01'],
    },
    {
      id: 'R-14',
      title: 'Intrusion into a clinic network closet',
      description: 'Someone gains physical access to a network closet and plugs in a rogue device.',
      category: 'Physical',
      ownerId: 'p-samuel',
      inherent: { likelihood: 2, impact: 3 },
      residual: { likelihood: 1, impact: 2 },
      treatment: 'mitigate',
      treatmentPlan: 'Locked closets, badge reviews and camera coverage.',
      reviewAt: d(55),
      controlIds: ['CL-PH-01', 'CL-PH-02'],
    },
  ];

  const evFor = (controlId: string) => evidence.filter((e) => e.controlIds[0] === controlId).map((e) => e.id);

  const requests: AuditRequest[] = [
    {
      id: 'PBC-001',
      title: 'Population of terminated users for the audit period',
      detail:
        'Provide the HR list of separations in the period with separation dates, and directory and EHR disable timestamps for each.',
      controlId: 'CL-HR-07',
      requestedById: 'p-kofi',
      assigneeId: 'p-ines',
      createdAt: d(-24),
      dueAt: d(-10),
      status: 'responded',
      evidenceIds: evFor('CL-HR-07').slice(0, 1),
      response: 'Leaver tickets attached with disable timestamps from the directory and ChartWell EHR.',
    },
    {
      id: 'PBC-002',
      title: 'Q3 user access review, ChartWell EHR',
      detail:
        'Provide the completed Q3 review with reviewer sign-off and evidence that removals were processed.',
      controlId: 'CL-AC-03',
      requestedById: 'p-helen',
      assigneeId: 'p-marcus',
      createdAt: d(-9),
      dueAt: d(5),
      status: 'open',
      evidenceIds: [],
    },
    {
      id: 'PBC-003',
      title: 'Backup restore test results, last two quarters',
      detail: 'Provide restore test records including restore duration and comparison with documented RTO.',
      controlId: 'CL-BC-02',
      requestedById: 'p-kofi',
      assigneeId: 'p-daniel',
      createdAt: d(-30),
      dueAt: d(-16),
      status: 'returned',
      evidenceIds: evFor('CL-BC-02'),
      response: 'Restore test ticket attached.',
    },
    {
      id: 'PBC-004',
      title: 'Signed BAA for every vendor with PHI access',
      detail:
        'Provide the BAA register and a signed BAA for each vendor marked as handling PHI in the AP ledger.',
      controlId: 'CL-VM-01',
      requestedById: 'p-helen',
      assigneeId: 'p-jonah',
      createdAt: d(-17),
      dueAt: d(-3),
      status: 'open',
      evidenceIds: [],
    },
    {
      id: 'PBC-005',
      title: 'Security awareness training completion',
      detail: 'Provide completion records for annual training reconciled to the active roster.',
      controlId: 'CL-HR-03',
      requestedById: 'p-kofi',
      assigneeId: 'p-tamara',
      createdAt: d(-28),
      dueAt: d(-14),
      status: 'accepted',
      evidenceIds: evFor('CL-HR-03').slice(0, 1),
      response: 'Completion report attached; 6 overdue staff are listed with remediation dates.',
    },
    {
      id: 'PBC-006',
      title: 'Penetration test report and remediation',
      detail:
        'Provide the most recent external penetration test report and evidence that high findings were remediated.',
      controlId: 'CL-EP-04',
      requestedById: 'p-helen',
      assigneeId: 'p-daniel',
      createdAt: d(-6),
      dueAt: d(8),
      status: 'open',
      evidenceIds: [],
    },
    {
      id: 'PBC-007',
      title: 'Change tickets for 25 sampled changes',
      detail: 'For the attached change sample, provide tickets showing approval before implementation.',
      controlId: 'CL-CH-01',
      requestedById: 'p-kofi',
      assigneeId: 'p-marcus',
      createdAt: d(-26),
      dueAt: d(-12),
      status: 'accepted',
      evidenceIds: evFor('CL-CH-01'),
      response: 'All 25 tickets attached.',
    },
    {
      id: 'PBC-008',
      title: 'Incident response plan and annual review evidence',
      detail: 'Provide the current incident response plan and evidence of its last approval.',
      controlId: 'CL-IR-01',
      requestedById: 'p-helen',
      assigneeId: 'p-marcus',
      createdAt: d(-12),
      dueAt: d(2),
      status: 'responded',
      evidenceIds: evFor('CL-IR-01'),
      response: 'Plan v4.2 attached; approval page is on page 2.',
    },
    {
      id: 'PBC-009',
      title: 'MFA enforcement configuration',
      detail: 'Provide conditional access policies and the MFA registration report.',
      controlId: 'CL-AC-05',
      requestedById: 'p-kofi',
      assigneeId: 'p-daniel',
      createdAt: d(-22),
      dueAt: d(-8),
      status: 'accepted',
      evidenceIds: evFor('CL-AC-05'),
      response: 'Policy export and registration report attached.',
    },
    {
      id: 'PBC-010',
      title: 'Committee minutes discussing security',
      detail:
        'Provide Compliance Committee minutes for the last two quarters showing review of security risks and metrics.',
      controlId: 'CL-GV-03',
      requestedById: 'p-helen',
      assigneeId: 'p-margaret',
      createdAt: d(-4),
      dueAt: d(10),
      status: 'open',
      evidenceIds: [],
    },
  ];

  const comments: Comment[] = [
    {
      id: 'CM-001',
      targetType: 'request',
      targetId: 'PBC-003',
      authorId: 'p-kofi',
      role: 'auditor',
      body: "The Q3 restore of the practice management database took 11h 40m against a 4h RTO. Please provide the remediation plan and a re-test, or management's response for the exception.",
      createdAt: `${d(-14)}T15:12:00.000Z`,
    },
    {
      id: 'CM-002',
      targetType: 'request',
      targetId: 'PBC-001',
      authorId: 'p-ines',
      role: 'owner',
      body: 'Two leavers in the sample were disabled late; both cases are documented in the tickets with the root cause (HR notice arrived after the last day).',
      createdAt: `${d(-11)}T10:40:00.000Z`,
    },
    {
      id: 'CM-003',
      targetType: 'control',
      targetId: 'CL-EP-05',
      authorId: 'p-renata',
      role: 'admin',
      body: 'Privacy filters ordered for Greenville and Spartanburg. Re-walkthrough scheduled once installed.',
      createdAt: `${d(-5)}T09:05:00.000Z`,
    },
    {
      id: 'CM-004',
      targetType: 'request',
      targetId: 'PBC-004',
      authorId: 'p-helen',
      role: 'auditor',
      body: 'This request is now past due. Please prioritise; the BAA population is a key input for our sampling.',
      createdAt: `${d(-2)}T14:30:00.000Z`,
    },
  ];

  const decisions: AddressableDecision[] = [
    {
      citation: '164.312(c)(2)',
      approach: 'alternative',
      rationale:
        "ePHI is stored only in ChartWell EHR (vendor hosted). Record integrity is protected by the vendor's audit trail and record versioning, required under the BAA and confirmed in its SOC 2 report. Cedarline relies on this equivalent measure instead of operating its own checksum mechanism.",
      decidedById: 'p-renata',
      decidedAt: d(-120),
    },
  ];

  return { controls, evidence, tests, risks, requests, comments, decisions };
}

/** Initial history for the tamper-evident log, hashed in order. */
export async function buildSeedLog(data: Omit<Dataset, 'log'>, today: string): Promise<ActivityEntry[]> {
  const items: Array<{
    day: number;
    time: string;
    actorId: string;
    role: ActivityEntry['role'];
    action: string;
    target: string;
    detail: string;
  }> = [];
  items.push({
    day: -30,
    time: '08:00',
    actorId: 'system',
    role: 'system',
    action: 'workspace.created',
    target: 'Cedarline Health',
    detail: `Workspace created with ${data.controls.length} controls, ${data.evidence.length} evidence items and ${data.risks.length} risks.`,
  });
  for (const q of [...data.requests].sort((a, b) => a.createdAt.localeCompare(b.createdAt))) {
    const offset = Math.round((Date.parse(q.createdAt) - Date.parse(today)) / 86_400_000);
    items.push({
      day: offset,
      time: '09:30',
      actorId: q.requestedById,
      role: 'auditor',
      action: 'request.created',
      target: q.id,
      detail: q.title,
    });
    if (q.status !== 'open')
      items.push({
        day: offset + 4,
        time: '16:10',
        actorId: q.assigneeId,
        role: 'owner',
        action: 'request.responded',
        target: q.id,
        detail: `${q.evidenceIds.length} evidence item(s) provided.`,
      });
    if (q.status === 'accepted' || q.status === 'returned')
      items.push({
        day: offset + 6,
        time: '11:20',
        actorId: q.requestedById,
        role: 'auditor',
        action: q.status === 'accepted' ? 'request.accepted' : 'request.returned',
        target: q.id,
        detail: q.status === 'accepted' ? 'Response accepted.' : 'Returned for more information.',
      });
  }
  const recentTests = [...data.tests].sort((a, b) => b.testedAt.localeCompare(a.testedAt)).slice(0, 8);
  for (const t of recentTests) {
    const offset = Math.round((Date.parse(t.testedAt) - Date.parse(today)) / 86_400_000);
    if (offset < -30) continue;
    items.push({
      day: offset,
      time: '13:45',
      actorId: t.testerId,
      role: 'admin',
      action: 'test.recorded',
      target: t.controlId,
      detail: `${t.id}: ${t.result === 'pass' ? 'Pass' : t.result === 'fail' ? 'Fail' : 'Pass with exceptions'}`,
    });
  }
  items.sort((a, b) => a.day - b.day || a.time.localeCompare(b.time));

  const log: ActivityEntry[] = [];
  for (const it of items) {
    const ts = `${addDays(today, Math.min(0, it.day))}T${it.time}:00.000Z`;
    const entry = await nextEntry(log[log.length - 1], {
      ts,
      actorId: it.actorId,
      actorName: it.actorId === 'system' ? 'System' : person(it.actorId).name,
      role: it.role,
      action: it.action,
      target: it.target,
      detail: it.detail,
    });
    log.push(entry);
  }
  return log;
}
