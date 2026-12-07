import { apiCommand, type CommandOptions } from '@/lib/api';

import type { ParsedRow } from './csv';
import type { ImportKind } from './templates';
import type { CommitSummary, ImportJob, ImportRow, RowAction } from './types';

// Import commands (docs/API_CONTRACTS.md §2). The client sends parsed strings only; the server
// validates, decides row states and performs every privileged write.

const jobPath = (jobId: string) => `/imports/${encodeURIComponent(jobId)}`;

export const createImport = (
  options: CommandOptions,
  input: { type: ImportKind; courseId: string; filename: string; rows: ParsedRow[] },
) => apiCommand<{ job: ImportJob; rows: ImportRow[] }>('POST', '/imports', input, options);

export const patchImportRow = (
  options: CommandOptions,
  jobId: string,
  rowId: string,
  body: { fields?: Record<string, string>; action?: RowAction },
) => apiCommand<ImportRow>('PATCH', `${jobPath(jobId)}/rows/${encodeURIComponent(rowId)}`, body, options);

export const recheckImport = (options: CommandOptions, jobId: string) =>
  apiCommand<{ job: ImportJob; rows: ImportRow[] }>('POST', `${jobPath(jobId)}/recheck`, {}, options);

export const commitImport = (options: CommandOptions, jobId: string) =>
  apiCommand<{ job: ImportJob; summary: CommitSummary }>('POST', `${jobPath(jobId)}/commit`, {}, options);
