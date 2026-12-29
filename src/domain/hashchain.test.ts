import { describe, expect, it } from 'vitest';
import { canonicalize, GENESIS_HASH, hashEntry, nextEntry, sha256Hex, verifyChain } from './hashchain';
import type { ActivityEntry } from './types';

async function chain(n: number): Promise<ActivityEntry[]> {
  const out: ActivityEntry[] = [];
  for (let i = 0; i < n; i++) {
    out.push(
      await nextEntry(out[out.length - 1], {
        ts: `2026-12-${String(i + 1).padStart(2, '0')}T10:00:00.000Z`,
        actorId: 'p-1',
        actorName: 'Renata Okafor',
        role: 'admin',
        action: 'evidence.created',
        target: `EV-${i}`,
        detail: `Entry ${i}`,
      }),
    );
  }
  return out;
}

describe('hash chain', () => {
  it('produces the standard SHA-256 digest', async () => {
    expect(await sha256Hex('abc')).toBe('ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad');
  });

  it('links the first entry to the genesis hash and each entry to its predecessor', async () => {
    const c = await chain(3);
    expect(c[0]!.prevHash).toBe(GENESIS_HASH);
    expect(c[1]!.prevHash).toBe(c[0]!.hash);
    expect(c[2]!.seq).toBe(3);
  });

  it('serialises fields in a fixed order regardless of object key order', async () => {
    const [e] = await chain(1);
    const { hash: _h, ...fields } = e!;
    const reordered = Object.fromEntries(Object.entries(fields).reverse()) as typeof fields;
    expect(canonicalize(reordered)).toBe(canonicalize(fields));
    expect(await hashEntry(reordered)).toBe(e!.hash);
  });

  it('verifies an untouched chain', async () => {
    const r = await verifyChain(await chain(5));
    expect(r.ok).toBe(true);
    if (r.ok) expect(r.count).toBe(5);
  });

  it('verifies an empty log', async () => {
    expect((await verifyChain([])).ok).toBe(true);
  });

  it('pinpoints an entry whose content was edited', async () => {
    const c = await chain(5);
    c[2] = { ...c[2]!, detail: 'Evidence quietly replaced' };
    const r = await verifyChain(c);
    expect(r.ok).toBe(false);
    if (!r.ok) {
      expect(r.seq).toBe(3);
      expect(r.kind).toBe('content_modified');
    }
  });

  it('catches an attacker who edits an entry and recomputes its hash (next link breaks)', async () => {
    const c = await chain(5);
    const { hash: _h, ...fields } = c[1]!;
    const forged = { ...fields, detail: 'forged' };
    c[1] = { ...forged, hash: await hashEntry(forged) };
    const r = await verifyChain(c);
    expect(r.ok).toBe(false);
    if (!r.ok) {
      expect(r.seq).toBe(3);
      expect(r.kind).toBe('broken_link');
    }
  });

  it('detects a deleted entry', async () => {
    const c = await chain(5);
    c.splice(2, 1);
    const r = await verifyChain(c);
    expect(r.ok).toBe(false);
    if (!r.ok) {
      expect(r.kind).toBe('sequence_gap');
      expect(r.index).toBe(2);
    }
  });

  it('detects truncation of the start of the log', async () => {
    const c = (await chain(4)).slice(1);
    const r = await verifyChain(c);
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.kind).toBe('sequence_gap');
  });
});
