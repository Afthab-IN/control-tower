import { describe, expect, it } from 'vitest';
import { CONTROL_DEFS } from '../data/controls';
import { CATALOG, findRequirement } from './catalog';
import type { FrameworkId } from './types';

describe('framework catalogs', () => {
  it('has all 93 ISO/IEC 27001:2022 Annex A controls in four themes (37, 8, 14, 34)', () => {
    const iso = CATALOG.iso27001;
    expect(iso).toHaveLength(93);
    const count = (p: string) => iso.filter((r) => r.id.startsWith(p)).length;
    expect([count('A.5.'), count('A.6.'), count('A.7.'), count('A.8.')]).toEqual([37, 8, 14, 34]);
    expect(findRequirement('iso27001', 'A.5.15')?.title).toBe('Access control');
    expect(findRequirement('iso27001', 'A.8.24')?.title).toBe('Use of cryptography');
    expect(findRequirement('iso27001', 'A.5.23')?.title).toBe(
      'Information security for use of cloud services',
    );
  });

  it('has the 38 SOC 2 criteria in scope (33 common criteria, A1.1 to A1.3, C1.1 to C1.2)', () => {
    expect(CATALOG.soc2).toHaveLength(38);
    expect(CATALOG.soc2.filter((r) => r.id.startsWith('CC'))).toHaveLength(33);
  });

  it('has the 22 NIST CSF 2.0 categories across six functions', () => {
    expect(CATALOG.csf).toHaveLength(22);
    expect(new Set(CATALOG.csf.map((r) => r.group)).size).toBe(6);
  });

  it('marks HIPAA Required and Addressable specifications as in the regulation', () => {
    const d = (id: string) => findRequirement('hipaa', id)?.hipaa;
    // Required
    for (const id of [
      '164.308(a)(1)(ii)(A)',
      '164.308(a)(1)(ii)(B)',
      '164.308(a)(6)(ii)',
      '164.308(a)(7)(ii)(A)',
      '164.308(a)(7)(ii)(C)',
      '164.310(d)(2)(i)',
      '164.310(d)(2)(ii)',
      '164.312(a)(2)(i)',
      '164.312(a)(2)(ii)',
      '164.312(b)',
      '164.312(d)',
    ])
      expect(d(id), id).toBe('R');
    // Addressable
    for (const id of [
      '164.308(a)(3)(ii)(A)',
      '164.308(a)(5)(ii)(D)',
      '164.308(a)(7)(ii)(D)',
      '164.308(a)(7)(ii)(E)',
      '164.310(a)(2)(iv)',
      '164.310(d)(2)(iii)',
      '164.312(a)(2)(iii)',
      '164.312(a)(2)(iv)',
      '164.312(c)(2)',
      '164.312(e)(2)(ii)',
    ])
      expect(d(id), id).toBe('A');
  });

  it('scopes out the clearinghouse specification for a provider', () => {
    expect(findRequirement('hipaa', '164.308(a)(4)(ii)(A)')?.notApplicable).toMatch(
      /not a health care clearinghouse/,
    );
  });

  it('has no duplicate citations within a framework', () => {
    for (const fw of Object.keys(CATALOG) as FrameworkId[]) {
      const ids = CATALOG[fw].map((r) => r.id);
      expect(new Set(ids).size, fw).toBe(ids.length);
    }
  });
});

describe('control library mappings', () => {
  it('has between 60 and 80 controls with unique ids in CL-XX-NN form', () => {
    expect(CONTROL_DEFS.length).toBeGreaterThanOrEqual(60);
    expect(CONTROL_DEFS.length).toBeLessThanOrEqual(80);
    const ids = CONTROL_DEFS.map((c) => c.id);
    expect(new Set(ids).size).toBe(ids.length);
    ids.forEach((id) => expect(id).toMatch(/^CL-[A-Z]{2}-\d{2}$/));
  });

  it('only cites requirements that exist in the catalogs (catches citation typos)', () => {
    const bad: string[] = [];
    for (const c of CONTROL_DEFS) {
      const check = (fw: FrameworkId, ids: string[]) =>
        ids.forEach((id) => {
          if (!findRequirement(fw, id)) bad.push(`${c.id} -> ${fw}:${id}`);
        });
      check('hipaa', c.h);
      check('soc2', c.soc);
      check('iso27001', c.iso);
      check('csf', c.csf);
    }
    expect(bad).toEqual([]);
  });

  it('covers every SOC 2 criterion and every CSF category with at least one control', () => {
    const soc = new Set(CONTROL_DEFS.flatMap((c) => c.soc));
    const csf = new Set(CONTROL_DEFS.flatMap((c) => c.csf));
    expect(CATALOG.soc2.filter((r) => !soc.has(r.id)).map((r) => r.id)).toEqual([]);
    expect(CATALOG.csf.filter((r) => !csf.has(r.id)).map((r) => r.id)).toEqual([]);
  });

  it('gives every applicable control evidence definitions and a test procedure', () => {
    for (const c of CONTROL_DEFS.filter((d) => !d.na)) {
      expect(c.ev.length, c.id).toBeGreaterThan(0);
      expect(c.tp.length, c.id).toBeGreaterThan(10);
    }
  });
});
