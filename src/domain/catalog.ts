import type { FrameworkId, Requirement } from './types';

/**
 * Framework reference catalogs.
 *
 * HIPAA: Security Rule, 45 CFR Part 164 Subpart C, as currently in force (the 2025 proposed rule that
 * would remove the Required/Addressable distinction is not final, so the designations below follow
 * the current text). Requirement units are implementation specifications, plus standards that have
 * no separate implementation specification (those are treated as Required, per 164.306(d)).
 * SOC 2: AICPA 2017 Trust Services Criteria (revised points of focus 2022), Security (CC1 to CC9),
 * Availability (A1) and Confidentiality (C1).
 * ISO/IEC 27001:2022 Annex A: all 93 controls with 2022 numbering.
 * NIST CSF 2.0: the 22 categories across the six functions.
 */

export const FRAMEWORK_META: Record<
  FrameworkId,
  { name: string; short: string; edition: string; unit: string }
> = {
  soc2: { name: 'SOC 2 Type II', short: 'SOC 2', edition: 'AICPA TSC 2017 (rev. 2022)', unit: 'criteria' },
  hipaa: {
    name: 'HIPAA Security Rule',
    short: 'HIPAA',
    edition: '45 CFR 164.308 to 164.316',
    unit: 'specifications',
  },
  iso27001: {
    name: 'ISO/IEC 27001:2022',
    short: 'ISO 27001',
    edition: 'Annex A, 2022 numbering',
    unit: 'Annex A controls',
  },
  csf: { name: 'NIST CSF 2.0', short: 'CSF 2.0', edition: 'Functions and categories', unit: 'categories' },
};

type H = [citation: string, title: string, designation: 'R' | 'A', standard: string, na?: string];

const ADMIN = '164.308 Administrative safeguards';
const PHYS = '164.310 Physical safeguards';
const TECH = '164.312 Technical safeguards';
const DOCS = '164.316 Policies, procedures and documentation';

const SMP = '164.308(a)(1) Security management process';
const WFS = '164.308(a)(3) Workforce security';
const IAM = '164.308(a)(4) Information access management';
const SAT = '164.308(a)(5) Security awareness and training';
const SIP = '164.308(a)(6) Security incident procedures';
const CP = '164.308(a)(7) Contingency plan';
const BAC = '164.308(b)(1) Business associate contracts and other arrangements';
const FAC = '164.310(a)(1) Facility access controls';
const DMC = '164.310(d)(1) Device and media controls';
const AC = '164.312(a)(1) Access control';
const INT = '164.312(c)(1) Integrity';
const TS = '164.312(e)(1) Transmission security';
const DOC = '164.316(b)(1) Documentation';

const hipaaRows: Array<[string, H[]]> = [
  [
    ADMIN,
    [
      ['164.308(a)(1)(ii)(A)', 'Risk analysis', 'R', SMP],
      ['164.308(a)(1)(ii)(B)', 'Risk management', 'R', SMP],
      ['164.308(a)(1)(ii)(C)', 'Sanction policy', 'R', SMP],
      ['164.308(a)(1)(ii)(D)', 'Information system activity review', 'R', SMP],
      [
        '164.308(a)(2)',
        'Assigned security responsibility',
        'R',
        '164.308(a)(2) Assigned security responsibility',
      ],
      ['164.308(a)(3)(ii)(A)', 'Authorization and/or supervision', 'A', WFS],
      ['164.308(a)(3)(ii)(B)', 'Workforce clearance procedure', 'A', WFS],
      ['164.308(a)(3)(ii)(C)', 'Termination procedures', 'A', WFS],
      [
        '164.308(a)(4)(ii)(A)',
        'Isolating health care clearinghouse functions',
        'R',
        IAM,
        'Cedarline Health is a health care provider, not a health care clearinghouse.',
      ],
      ['164.308(a)(4)(ii)(B)', 'Access authorization', 'A', IAM],
      ['164.308(a)(4)(ii)(C)', 'Access establishment and modification', 'A', IAM],
      ['164.308(a)(5)(ii)(A)', 'Security reminders', 'A', SAT],
      ['164.308(a)(5)(ii)(B)', 'Protection from malicious software', 'A', SAT],
      ['164.308(a)(5)(ii)(C)', 'Log-in monitoring', 'A', SAT],
      ['164.308(a)(5)(ii)(D)', 'Password management', 'A', SAT],
      ['164.308(a)(6)(ii)', 'Response and reporting', 'R', SIP],
      ['164.308(a)(7)(ii)(A)', 'Data backup plan', 'R', CP],
      ['164.308(a)(7)(ii)(B)', 'Disaster recovery plan', 'R', CP],
      ['164.308(a)(7)(ii)(C)', 'Emergency mode operation plan', 'R', CP],
      ['164.308(a)(7)(ii)(D)', 'Testing and revision procedures', 'A', CP],
      ['164.308(a)(7)(ii)(E)', 'Applications and data criticality analysis', 'A', CP],
      ['164.308(a)(8)', 'Evaluation', 'R', '164.308(a)(8) Evaluation'],
      ['164.308(b)(3)', 'Written contract or other arrangement', 'R', BAC],
    ],
  ],
  [
    PHYS,
    [
      ['164.310(a)(2)(i)', 'Contingency operations', 'A', FAC],
      ['164.310(a)(2)(ii)', 'Facility security plan', 'A', FAC],
      ['164.310(a)(2)(iii)', 'Access control and validation procedures', 'A', FAC],
      ['164.310(a)(2)(iv)', 'Maintenance records', 'A', FAC],
      ['164.310(b)', 'Workstation use', 'R', '164.310(b) Workstation use'],
      ['164.310(c)', 'Workstation security', 'R', '164.310(c) Workstation security'],
      ['164.310(d)(2)(i)', 'Disposal', 'R', DMC],
      ['164.310(d)(2)(ii)', 'Media re-use', 'R', DMC],
      ['164.310(d)(2)(iii)', 'Accountability', 'A', DMC],
      ['164.310(d)(2)(iv)', 'Data backup and storage', 'A', DMC],
    ],
  ],
  [
    TECH,
    [
      ['164.312(a)(2)(i)', 'Unique user identification', 'R', AC],
      ['164.312(a)(2)(ii)', 'Emergency access procedure', 'R', AC],
      ['164.312(a)(2)(iii)', 'Automatic logoff', 'A', AC],
      ['164.312(a)(2)(iv)', 'Encryption and decryption', 'A', AC],
      ['164.312(b)', 'Audit controls', 'R', '164.312(b) Audit controls'],
      ['164.312(c)(2)', 'Mechanism to authenticate electronic protected health information', 'A', INT],
      ['164.312(d)', 'Person or entity authentication', 'R', '164.312(d) Person or entity authentication'],
      ['164.312(e)(2)(i)', 'Integrity controls', 'A', TS],
      ['164.312(e)(2)(ii)', 'Encryption', 'A', TS],
    ],
  ],
  [
    DOCS,
    [
      ['164.316(a)', 'Policies and procedures', 'R', '164.316(a) Policies and procedures'],
      ['164.316(b)(2)(i)', 'Time limit (retain 6 years)', 'R', DOC],
      ['164.316(b)(2)(ii)', 'Availability', 'R', DOC],
      ['164.316(b)(2)(iii)', 'Updates', 'R', DOC],
    ],
  ],
];

const hipaa: Requirement[] = hipaaRows.flatMap(([group, rows]) =>
  rows.map(([id, title, designation, standard, na]) => ({
    id,
    framework: 'hipaa' as const,
    title,
    group,
    hipaa: designation,
    standard,
    ...(na ? { notApplicable: na } : {}),
  })),
);

const soc2Groups: Record<string, string> = {
  CC1: 'CC1 Control environment',
  CC2: 'CC2 Communication and information',
  CC3: 'CC3 Risk assessment',
  CC4: 'CC4 Monitoring activities',
  CC5: 'CC5 Control activities',
  CC6: 'CC6 Logical and physical access',
  CC7: 'CC7 System operations',
  CC8: 'CC8 Change management',
  CC9: 'CC9 Risk mitigation',
  A1: 'A1 Availability',
  C1: 'C1 Confidentiality',
};

const soc2Rows: Array<[string, string]> = [
  ['CC1.1', 'Demonstrates commitment to integrity and ethical values'],
  ['CC1.2', 'Board exercises oversight responsibility'],
  ['CC1.3', 'Establishes structure, authority and responsibility'],
  ['CC1.4', 'Demonstrates commitment to competence'],
  ['CC1.5', 'Enforces accountability'],
  ['CC2.1', 'Uses relevant, quality information'],
  ['CC2.2', 'Communicates internally'],
  ['CC2.3', 'Communicates with external parties'],
  ['CC3.1', 'Specifies suitable objectives'],
  ['CC3.2', 'Identifies and analyzes risk'],
  ['CC3.3', 'Assesses fraud risk'],
  ['CC3.4', 'Identifies and analyzes significant change'],
  ['CC4.1', 'Conducts ongoing and separate evaluations'],
  ['CC4.2', 'Evaluates and communicates deficiencies'],
  ['CC5.1', 'Selects and develops control activities'],
  ['CC5.2', 'Selects and develops general controls over technology'],
  ['CC5.3', 'Deploys through policies and procedures'],
  ['CC6.1', 'Logical access security software, infrastructure and architectures'],
  ['CC6.2', 'Registers and authorizes users before issuing credentials'],
  ['CC6.3', 'Authorizes, modifies and removes access by role'],
  ['CC6.4', 'Restricts physical access to facilities and assets'],
  ['CC6.5', 'Discontinues protections over disposed physical assets'],
  ['CC6.6', 'Protects against threats from outside system boundaries'],
  ['CC6.7', 'Restricts transmission, movement and removal of information'],
  ['CC6.8', 'Prevents or detects unauthorized or malicious software'],
  ['CC7.1', 'Detects configuration changes and new vulnerabilities'],
  ['CC7.2', 'Monitors system components for anomalies'],
  ['CC7.3', 'Evaluates security events'],
  ['CC7.4', 'Responds to identified security incidents'],
  ['CC7.5', 'Recovers from identified security incidents'],
  ['CC8.1', 'Manages changes to infrastructure, data and software'],
  ['CC9.1', 'Mitigates risk from business disruption'],
  ['CC9.2', 'Assesses and manages vendor and business partner risk'],
  ['A1.1', 'Manages capacity demand'],
  ['A1.2', 'Environmental protections, backup and recovery infrastructure'],
  ['A1.3', 'Tests recovery plan procedures'],
  ['C1.1', 'Identifies and maintains confidential information'],
  ['C1.2', 'Disposes of confidential information'],
];

const soc2: Requirement[] = soc2Rows.map(([id, title]) => ({
  id,
  framework: 'soc2' as const,
  title,
  group: soc2Groups[id.split('.')[0] ?? ''] ?? 'Other',
}));

const isoThemes: Record<string, string> = {
  '5': 'A.5 Organizational controls',
  '6': 'A.6 People controls',
  '7': 'A.7 Physical controls',
  '8': 'A.8 Technological controls',
};

const isoRows: Array<[string, string, string?]> = [
  ['A.5.1', 'Policies for information security'],
  ['A.5.2', 'Information security roles and responsibilities'],
  ['A.5.3', 'Segregation of duties'],
  ['A.5.4', 'Management responsibilities'],
  ['A.5.5', 'Contact with authorities'],
  ['A.5.6', 'Contact with special interest groups'],
  ['A.5.7', 'Threat intelligence'],
  ['A.5.8', 'Information security in project management'],
  ['A.5.9', 'Inventory of information and other associated assets'],
  ['A.5.10', 'Acceptable use of information and other associated assets'],
  ['A.5.11', 'Return of assets'],
  ['A.5.12', 'Classification of information'],
  ['A.5.13', 'Labelling of information'],
  ['A.5.14', 'Information transfer'],
  ['A.5.15', 'Access control'],
  ['A.5.16', 'Identity management'],
  ['A.5.17', 'Authentication information'],
  ['A.5.18', 'Access rights'],
  ['A.5.19', 'Information security in supplier relationships'],
  ['A.5.20', 'Addressing information security within supplier agreements'],
  ['A.5.21', 'Managing information security in the ICT supply chain'],
  ['A.5.22', 'Monitoring, review and change management of supplier services'],
  ['A.5.23', 'Information security for use of cloud services'],
  ['A.5.24', 'Information security incident management planning and preparation'],
  ['A.5.25', 'Assessment and decision on information security events'],
  ['A.5.26', 'Response to information security incidents'],
  ['A.5.27', 'Learning from information security incidents'],
  ['A.5.28', 'Collection of evidence'],
  ['A.5.29', 'Information security during disruption'],
  ['A.5.30', 'ICT readiness for business continuity'],
  ['A.5.31', 'Legal, statutory, regulatory and contractual requirements'],
  ['A.5.32', 'Intellectual property rights'],
  ['A.5.33', 'Protection of records'],
  ['A.5.34', 'Privacy and protection of PII'],
  ['A.5.35', 'Independent review of information security'],
  ['A.5.36', 'Compliance with policies, rules and standards for information security'],
  ['A.5.37', 'Documented operating procedures'],
  ['A.6.1', 'Screening'],
  ['A.6.2', 'Terms and conditions of employment'],
  ['A.6.3', 'Information security awareness, education and training'],
  ['A.6.4', 'Disciplinary process'],
  ['A.6.5', 'Responsibilities after termination or change of employment'],
  ['A.6.6', 'Confidentiality or non-disclosure agreements'],
  ['A.6.7', 'Remote working'],
  ['A.6.8', 'Information security event reporting'],
  ['A.7.1', 'Physical security perimeters'],
  ['A.7.2', 'Physical entry'],
  ['A.7.3', 'Securing offices, rooms and facilities'],
  ['A.7.4', 'Physical security monitoring'],
  ['A.7.5', 'Protecting against physical and environmental threats'],
  ['A.7.6', 'Working in secure areas'],
  ['A.7.7', 'Clear desk and clear screen'],
  ['A.7.8', 'Equipment siting and protection'],
  ['A.7.9', 'Security of assets off-premises'],
  ['A.7.10', 'Storage media'],
  ['A.7.11', 'Supporting utilities'],
  ['A.7.12', 'Cabling security'],
  ['A.7.13', 'Equipment maintenance'],
  ['A.7.14', 'Secure disposal or re-use of equipment'],
  ['A.8.1', 'User endpoint devices'],
  ['A.8.2', 'Privileged access rights'],
  ['A.8.3', 'Information access restriction'],
  [
    'A.8.4',
    'Access to source code',
    'Excluded in the Statement of Applicability: Cedarline does not develop or hold source code; all clinical and business systems are vendor SaaS.',
  ],
  ['A.8.5', 'Secure authentication'],
  ['A.8.6', 'Capacity management'],
  ['A.8.7', 'Protection against malware'],
  ['A.8.8', 'Management of technical vulnerabilities'],
  ['A.8.9', 'Configuration management'],
  ['A.8.10', 'Information deletion'],
  ['A.8.11', 'Data masking'],
  ['A.8.12', 'Data leakage prevention'],
  ['A.8.13', 'Information backup'],
  ['A.8.14', 'Redundancy of information processing facilities'],
  ['A.8.15', 'Logging'],
  ['A.8.16', 'Monitoring activities'],
  ['A.8.17', 'Clock synchronization'],
  ['A.8.18', 'Use of privileged utility programs'],
  ['A.8.19', 'Installation of software on operational systems'],
  ['A.8.20', 'Networks security'],
  ['A.8.21', 'Security of network services'],
  ['A.8.22', 'Segregation of networks'],
  ['A.8.23', 'Web filtering'],
  ['A.8.24', 'Use of cryptography'],
  [
    'A.8.25',
    'Secure development life cycle',
    'Excluded in the Statement of Applicability: no in-house software development.',
  ],
  ['A.8.26', 'Application security requirements'],
  ['A.8.27', 'Secure system architecture and engineering principles'],
  [
    'A.8.28',
    'Secure coding',
    'Excluded in the Statement of Applicability: no in-house software development.',
  ],
  ['A.8.29', 'Security testing in development and acceptance'],
  ['A.8.30', 'Outsourced development'],
  ['A.8.31', 'Separation of development, test and production environments'],
  ['A.8.32', 'Change management'],
  ['A.8.33', 'Test information'],
  ['A.8.34', 'Protection of information systems during audit testing'],
];

const iso27001: Requirement[] = isoRows.map(([id, title, na]) => ({
  id,
  framework: 'iso27001' as const,
  title,
  group: isoThemes[id.split('.')[1] ?? ''] ?? 'Other',
  ...(na ? { notApplicable: na } : {}),
}));

const csfFunctions: Record<string, string> = {
  GV: 'GV Govern',
  ID: 'ID Identify',
  PR: 'PR Protect',
  DE: 'DE Detect',
  RS: 'RS Respond',
  RC: 'RC Recover',
};

const csfRows: Array<[string, string]> = [
  ['GV.OC', 'Organizational Context'],
  ['GV.RM', 'Risk Management Strategy'],
  ['GV.RR', 'Roles, Responsibilities, and Authorities'],
  ['GV.PO', 'Policy'],
  ['GV.OV', 'Oversight'],
  ['GV.SC', 'Cybersecurity Supply Chain Risk Management'],
  ['ID.AM', 'Asset Management'],
  ['ID.RA', 'Risk Assessment'],
  ['ID.IM', 'Improvement'],
  ['PR.AA', 'Identity Management, Authentication, and Access Control'],
  ['PR.AT', 'Awareness and Training'],
  ['PR.DS', 'Data Security'],
  ['PR.PS', 'Platform Security'],
  ['PR.IR', 'Technology Infrastructure Resilience'],
  ['DE.CM', 'Continuous Monitoring'],
  ['DE.AE', 'Adverse Event Analysis'],
  ['RS.MA', 'Incident Management'],
  ['RS.AN', 'Incident Analysis'],
  ['RS.CO', 'Incident Response Reporting and Communication'],
  ['RS.MI', 'Incident Mitigation'],
  ['RC.RP', 'Incident Recovery Plan Execution'],
  ['RC.CO', 'Incident Recovery Communication'],
];

const csf: Requirement[] = csfRows.map(([id, title]) => ({
  id,
  framework: 'csf' as const,
  title,
  group: csfFunctions[id.split('.')[0] ?? ''] ?? 'Other',
}));

export const CATALOG: Record<FrameworkId, Requirement[]> = { hipaa, soc2, iso27001, csf };

export const ALL_REQUIREMENTS: Requirement[] = [...soc2, ...hipaa, ...iso27001, ...csf];

const index = new Map<string, Requirement>(ALL_REQUIREMENTS.map((r) => [`${r.framework}:${r.id}`, r]));

export function findRequirement(framework: FrameworkId, id: string): Requirement | undefined {
  return index.get(`${framework}:${id}`);
}

/** Groups in display order for a framework. */
export function groupsOf(framework: FrameworkId): string[] {
  const seen: string[] = [];
  for (const r of CATALOG[framework]) if (!seen.includes(r.group)) seen.push(r.group);
  return seen;
}
