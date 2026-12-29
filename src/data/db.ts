import Dexie, { type Table } from 'dexie';
import type {
  ActivityEntry,
  AddressableDecision,
  AuditRequest,
  Comment,
  Control,
  ControlTest,
  Evidence,
  Risk,
  StoredFile,
} from '../domain/types';

export interface MetaRow {
  key: string;
  value: string;
}

/** IndexedDB schema. Everything stays in this browser profile; nothing is sent to a server. */
export class ControlTowerDB extends Dexie {
  meta!: Table<MetaRow, string>;
  controls!: Table<Control, string>;
  evidence!: Table<Evidence, string>;
  files!: Table<StoredFile, string>;
  tests!: Table<ControlTest, string>;
  risks!: Table<Risk, string>;
  requests!: Table<AuditRequest, string>;
  comments!: Table<Comment, string>;
  decisions!: Table<AddressableDecision, string>;
  log!: Table<ActivityEntry, number>;

  constructor(name = 'control-tower') {
    super(name);
    this.version(1).stores({
      meta: 'key',
      controls: 'id',
      evidence: 'id',
      files: 'id, evidenceId',
      tests: 'id, controlId',
      risks: 'id',
      requests: 'id',
      comments: 'id, targetId',
      decisions: 'citation',
      log: 'seq',
    });
  }
}

export const db = new ControlTowerDB();
