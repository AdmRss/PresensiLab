import type { ImportKind } from './templates';

// Mirrors backend/src/modules/imports (DATA_MODEL import_jobs). States come only from the server.

export type RowState =
  | 'valid'
  | 'warning'
  | 'error'
  | 'duplicate_in_file'
  | 'already_exists'
  | 'conflict_other_lab'
  | 'waiting_registration';

export type RowAction = 'insert' | 'update' | 'deny';
export type CommitStatus = 'pending' | 'committed' | 'failed' | 'denied';

export type JobCounts = {
  total: number;
  valid: number;
  warning: number;
  error: number;
  duplicate: number;
  existing: number;
  conflict: number;
  waiting: number;
  created: number;
  updated: number;
  failed: number;
  denied: number;
  pending: number;
};

export type ImportJob = {
  id: string;
  ownerUid: string;
  courseId: string;
  type: ImportKind;
  filename: string;
  state: 'open' | 'partial' | 'completed';
  counts: JobCounts;
  createdAt: Date | null;
};

export type ImportRow = {
  id: string;
  rowNumber: number;
  fields: Record<string, string>;
  validationStatus: RowState;
  errorCode: string | null;
  warnings: string[];
  duplicateOf: number | null;
  conflictLabId: string | null;
  conflictMembershipId: string | null;
  action: RowAction;
  commitStatus: CommitStatus;
  commitError: string | null;
  result: 'created' | 'updated' | null;
};

export type CommitSummary = { created: number; updated: number; failed: number; waiting: number; denied: number };
