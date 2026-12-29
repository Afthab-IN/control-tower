import type { ActivityEntry, ActivityFields } from './types';

/**
 * Tamper-evident activity log. Each entry stores the SHA-256 of the previous entry, and its own
 * hash covers every field including that link. Editing any entry changes its hash, which no longer
 * matches the next entry's prevHash; deleting or reordering entries breaks the sequence.
 */

export const GENESIS_HASH = '0'.repeat(64);

const FIELD_ORDER: Array<keyof ActivityFields> = [
  'seq',
  'ts',
  'actorId',
  'actorName',
  'role',
  'action',
  'target',
  'detail',
  'prevHash',
];

/** Stable serialisation: fixed key order, so the same fields always hash the same way. */
export function canonicalize(fields: ActivityFields): string {
  return JSON.stringify(FIELD_ORDER.map((k) => [k, fields[k]]));
}

export async function sha256Hex(text: string): Promise<string> {
  const buf = await globalThis.crypto.subtle.digest('SHA-256', new TextEncoder().encode(text));
  return Array.from(new Uint8Array(buf), (b) => b.toString(16).padStart(2, '0')).join('');
}

export async function hashEntry(fields: ActivityFields): Promise<string> {
  return sha256Hex(canonicalize(fields));
}

export type NewEntry = Omit<ActivityFields, 'seq' | 'prevHash'>;

/** Builds the next entry in the chain after `prev` (or the genesis entry when prev is undefined). */
export async function nextEntry(prev: ActivityEntry | undefined, data: NewEntry): Promise<ActivityEntry> {
  const fields: ActivityFields = {
    ...data,
    seq: prev ? prev.seq + 1 : 1,
    prevHash: prev ? prev.hash : GENESIS_HASH,
  };
  return { ...fields, hash: await hashEntry(fields) };
}

export type VerifyResult =
  | { ok: true; count: number; head: string }
  | {
      ok: false;
      count: number;
      /** Index in the array and sequence number of the first bad entry. */
      index: number;
      seq: number;
      kind: 'content_modified' | 'broken_link' | 'sequence_gap';
      message: string;
    };

function stripHash(e: ActivityEntry): ActivityFields {
  return {
    seq: e.seq,
    ts: e.ts,
    actorId: e.actorId,
    actorName: e.actorName,
    role: e.role,
    action: e.action,
    target: e.target,
    detail: e.detail,
    prevHash: e.prevHash,
  };
}

/** Recomputes the whole chain (entries sorted by seq ascending) and reports the first break. */
export async function verifyChain(entries: ActivityEntry[]): Promise<VerifyResult> {
  let prevHash = GENESIS_HASH;
  let expectedSeq = entries[0]?.seq ?? 1;
  if (entries.length && entries[0]!.seq !== 1) {
    return {
      ok: false,
      count: entries.length,
      index: 0,
      seq: entries[0]!.seq,
      kind: 'sequence_gap',
      message: `The log starts at entry ${entries[0]!.seq}; entries before it are missing.`,
    };
  }
  for (let i = 0; i < entries.length; i++) {
    const e = entries[i]!;
    if (e.seq !== expectedSeq) {
      return {
        ok: false,
        count: entries.length,
        index: i,
        seq: e.seq,
        kind: 'sequence_gap',
        message: `Expected entry ${expectedSeq} but found ${e.seq}; an entry was removed or reordered.`,
      };
    }
    if (e.prevHash !== prevHash) {
      return {
        ok: false,
        count: entries.length,
        index: i,
        seq: e.seq,
        kind: 'broken_link',
        message: `Entry ${e.seq} does not point to the hash of entry ${e.seq - 1}.`,
      };
    }
    const recomputed = await hashEntry(stripHash(e));
    if (recomputed !== e.hash) {
      return {
        ok: false,
        count: entries.length,
        index: i,
        seq: e.seq,
        kind: 'content_modified',
        message: `Entry ${e.seq} was modified after it was written: its stored hash no longer matches its contents.`,
      };
    }
    prevHash = e.hash;
    expectedSeq += 1;
  }
  return { ok: true, count: entries.length, head: prevHash };
}
