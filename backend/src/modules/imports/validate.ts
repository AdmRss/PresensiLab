import { z } from 'zod';

import { codeSchema, nimSchema } from '../../lib/normalize';
import { MAX_FINE_IDR, MIN_FINE_IDR } from '../labs/schemas';
import type { ImportType, LabRowFields, PersonRowFields, RowAction } from './schemas';

// Pure row validation for CSV imports (BR-006). The service looks the referenced documents up
// (in bulk for review, inside the row transaction at commit) and these functions decide the
// row state, so review and commit always apply the same rules as single insert (LAB-002).

export type RowState =
  | 'valid'
  | 'warning'
  | 'error'
  | 'duplicate_in_file'
  | 'already_exists'
  | 'conflict_other_lab'
  | 'waiting_registration';

export type CommitStatus = 'pending' | 'committed' | 'failed' | 'denied';

export type Classification = {
  state: RowState;
  errorCode: string | null;
  warnings: string[];
  duplicateOf: number | null;
  conflictLabId: string | null;
  conflictMembershipId: string | null;
};

const ok = (warnings: string[] = []): Classification => ({
  state: warnings.length > 0 ? 'warning' : 'valid',
  errorCode: null,
  warnings,
  duplicateOf: null,
  conflictLabId: null,
  conflictMembershipId: null,
});
const withState = (state: RowState, extra: Partial<Classification> = {}): Classification => ({
  ...ok(),
  state,
  ...extra,
});
const error = (errorCode: string): Classification => withState('error', { errorCode });

// ── Actions (DecisionToggle, DESIGN §4, D-035) ────────────────────────────────────────────

// Terima is only for rows that validate; Perbarui only for already_exists (explicit update,
// never a silent overwrite); Tolak is always possible (D-035). A waiting row's `insert` means
// "keep waiting": commit skips it until a recheck finds the account (BR-006); the app shows
// Terima disabled on it and Tolak as a toggle.
export function allowedActions(state: RowState): RowAction[] {
  if (state === 'valid' || state === 'warning' || state === 'waiting_registration') return ['insert', 'deny'];
  if (state === 'already_exists') return ['update', 'deny'];
  return ['deny'];
}

export const defaultAction = (state: RowState): RowAction =>
  state === 'valid' || state === 'warning' || state === 'waiting_registration' ? 'insert' : 'deny';

// Keeps the user's choice when the state did not change and the choice is still allowed.
// `keepDeny` (recheck) also keeps an explicit Tolak when the state changes.
export function nextAction(previous: RowAction | null, previousState: RowState | null, state: RowState, keepDeny = false): RowAction {
  if (previous === 'deny' && keepDeny) return 'deny';
  if (previous && previousState === state && allowedActions(state).includes(previous)) return previous;
  return defaultAction(state);
}

// Rows the commit writes now: accepted rows whose account exists, plus denied rows.
export const isCommittable = (state: RowState, action: RowAction) => action === 'deny' || state !== 'waiting_registration';

// ── Normalization ────────────────────────────────────────────────────────────────────────

const emailSchema = z.email();
const collapse = (s: string) => s.trim().replace(/\s+/g, ' ');
const sameText = (a: string, b: string) => collapse(a).toLowerCase() === collapse(b).toLowerCase();

// "-6,9730" → -6.973 (a decimal comma reaches us only quoted or from a semicolon file).
export function parseDecimal(raw: string): number | null {
  const s = raw.trim().replace(/^(-?\d+),(\d+)$/, '$1.$2');
  if (!/^-?\d+(\.\d+)?$/.test(s)) return null;
  const n = Number(s);
  return Number.isFinite(n) ? n : null;
}

const parseWhole = (raw: string): number | null => (/^\d{1,9}$/.test(raw.trim()) ? Number(raw.trim()) : null);

// Rupiah may use dots as thousands separators: "10.000" or "10000".
export function parseRupiah(raw: string): number | null {
  const s = raw.trim();
  if (/^\d{1,3}(\.\d{3})+$/.test(s)) return Number(s.replace(/\./g, ''));
  return parseWhole(s);
}

export type PersonValues = { nim: string; name: string; email: string; labCode: string };

export function normalizePerson(fields: PersonRowFields, columnMismatch = false) {
  const values: PersonValues = {
    nim: fields.nim.trim().toUpperCase(),
    name: collapse(fields.nama),
    email: fields.email.trim(),
    labCode: fields.kode_lab.trim().toUpperCase(),
  };
  const warnings: string[] = [];
  let problem: string | null = null;
  const fail = (code: string) => {
    problem ??= code;
  };

  if (columnMismatch) fail('COLUMN_COUNT');
  if (values.nim === '') fail('NIM_EMPTY');
  else if (!nimSchema.safeParse(values.nim).success) fail('NIM_INVALID');
  if (values.labCode === '') fail('LAB_EMPTY');
  else if (!codeSchema.safeParse(values.labCode).success) fail('LAB_NOT_FOUND');
  if (values.email === '') warnings.push('EMAIL_EMPTY');
  else if (!emailSchema.safeParse(values.email).success) fail('EMAIL_INVALID');
  if (values.name === '') warnings.push('NAME_EMPTY');
  else if (values.name.length > 100) fail('NAME_INVALID');

  return { values, problem: problem as string | null, warnings };
}

export type LabValues = {
  courseCode: string;
  code: string;
  name: string;
  locationLabel: string;
  latitude: number;
  longitude: number;
  radiusM: number;
  gracePeriodMin: number;
  fineAmountIdr: number;
};

export function normalizeLab(fields: LabRowFields, columnMismatch = false) {
  const latitude = parseDecimal(fields.latitude);
  const longitude = parseDecimal(fields.longitude);
  const radiusM = parseWhole(fields.radius_m);
  const gracePeriodMin = parseWhole(fields.grace_period_min);
  const fineAmountIdr = parseRupiah(fields.fine_amount_idr);
  const values: LabValues = {
    courseCode: fields.kode_mk.trim().toUpperCase(),
    code: fields.kode_lab.trim().toUpperCase(),
    name: collapse(fields.nama_lab),
    locationLabel: collapse(fields.lokasi),
    latitude: latitude ?? NaN,
    longitude: longitude ?? NaN,
    radiusM: radiusM ?? NaN,
    gracePeriodMin: gracePeriodMin ?? NaN,
    fineAmountIdr: fineAmountIdr ?? NaN,
  };
  let problem: string | null = null;
  const fail = (code: string) => {
    problem ??= code;
  };

  // Same limits as POST /labs (labs/schemas.ts, BR-005).
  if (columnMismatch) fail('COLUMN_COUNT');
  if (values.courseCode === '') fail('COURSE_EMPTY');
  if (values.code === '') fail('CODE_EMPTY');
  else if (!codeSchema.safeParse(values.code).success) fail('CODE_INVALID');
  if (values.name === '') fail('NAME_EMPTY');
  else if (values.name.length > 100) fail('NAME_INVALID');
  if (values.locationLabel === '') fail('LOCATION_EMPTY');
  else if (values.locationLabel.length > 120) fail('LOCATION_INVALID');
  if (latitude === null || latitude < -90 || latitude > 90) fail('LAT_INVALID');
  if (longitude === null || longitude < -180 || longitude > 180) fail('LNG_INVALID');
  if (radiusM === null || radiusM < 50) fail('RADIUS_INVALID');
  if (gracePeriodMin === null || gracePeriodMin > 60) fail('GRACE_INVALID');
  if (fineAmountIdr === null || fineAmountIdr < MIN_FINE_IDR || fineAmountIdr > MAX_FINE_IDR) fail('FINE_INVALID');

  return { values, problem: problem as string | null };
}

// ── Duplicates within the file ───────────────────────────────────────────────────────────

// Stable keys (BR-006): Praktikan = NIM (one lab per course), Asprak = NIM + lab, lab = code.
export function rowKey(type: ImportType, fields: Record<string, string>): string | null {
  if (type === 'labs') {
    const code = (fields.kode_lab ?? '').trim().toUpperCase();
    return code === '' ? null : code;
  }
  const nim = (fields.nim ?? '').trim().toUpperCase();
  if (nim === '') return null;
  return type === 'students' ? nim : `${nim}|${(fields.kode_lab ?? '').trim().toUpperCase()}`;
}

// First occurrence is retained; later rows point at it.
export function duplicateMap(type: ImportType, rows: { rowNumber: number; fields: Record<string, string> }[]) {
  const first = new Map<string, number>();
  const result = new Map<number, number>();
  for (const row of [...rows].sort((a, b) => a.rowNumber - b.rowNumber)) {
    const key = rowKey(type, row.fields);
    if (key === null) continue;
    const earlier = first.get(key);
    if (earlier === undefined) first.set(key, row.rowNumber);
    else result.set(row.rowNumber, earlier);
  }
  return result;
}

// Lab names repeated within the file (flagged as a warning, BR-006).
export function repeatedLabNames(rows: { rowNumber: number; fields: Record<string, string> }[]) {
  const seen = new Map<string, number>();
  for (const row of rows) {
    const name = collapse(row.fields.nama_lab ?? '').toLowerCase();
    if (name) seen.set(name, (seen.get(name) ?? 0) + 1);
  }
  return new Set([...seen].filter(([, count]) => count > 1).map(([name]) => name));
}

// ── Classification ───────────────────────────────────────────────────────────────────────

export type LabRef = { id: string; courseId: string; archived: boolean };
export type Account = { uid: string; name: string; nim: string; email: string | null };

export type PersonLookup = {
  lab: LabRef | null;
  account: Account | null;
  // student_memberships/{courseId}_{uid}
  membership: { id: string; labId: string; active: boolean } | null;
  // assistant_assignments/{labId}_{uid} is active
  assignedHere: boolean;
  // any active Asprak assignment of this account in the course
  assistantInCourse: boolean;
};

export function classifyPerson(
  type: 'students' | 'assistants',
  courseId: string,
  normalized: ReturnType<typeof normalizePerson>,
  lookup: PersonLookup,
  duplicateOf: number | null,
): Classification {
  const { values, problem, warnings } = normalized;
  if (problem) return error(problem);
  if (!lookup.lab || lookup.lab.courseId !== courseId) return error('LAB_NOT_FOUND'); // managed scope
  if (lookup.lab.archived) return error('LAB_ARCHIVED');
  if (duplicateOf !== null) return withState('duplicate_in_file', { duplicateOf });

  const account = lookup.account;
  if (!account) return withState('waiting_registration'); // never grants access (BR-001)
  if (values.email && account.email && !sameText(values.email, account.email)) return error('EMAIL_MISMATCH');

  const nameWarnings = values.name && !sameText(values.name, account.name) ? ['NAME_DIFFERS'] : [];
  const allWarnings = [...warnings, ...nameWarnings];
  const membershipActive = lookup.membership?.active === true;

  if (type === 'students') {
    if (lookup.assistantInCourse) return error('ROLE_CONFLICT');
    if (membershipActive && lookup.membership) {
      if (lookup.membership.labId === lookup.lab.id) return withState('already_exists', { warnings: allWarnings });
      return withState('conflict_other_lab', {
        conflictLabId: lookup.membership.labId,
        conflictMembershipId: lookup.membership.id,
      });
    }
    return ok(allWarnings);
  }

  if (membershipActive) return error('ROLE_CONFLICT');
  if (lookup.assignedHere) return withState('already_exists', { warnings: allWarnings });
  return ok(allWarnings);
}

export type LabLookup = {
  courseCode: string | null; // the job course's code
  existing: LabRef | null; // lab with this code (any course)
  nameTakenInCourse: boolean; // another lab of the course already uses this name
};

export function classifyLab(
  courseId: string,
  normalized: ReturnType<typeof normalizeLab>,
  lookup: LabLookup,
  duplicateOf: number | null,
  nameRepeatedInFile: boolean,
): Classification {
  const { values, problem } = normalized;
  if (problem) return error(problem);
  if (!lookup.courseCode || values.courseCode !== lookup.courseCode) return error('COURSE_MISMATCH');
  if (duplicateOf !== null) return withState('duplicate_in_file', { duplicateOf });

  const warnings = nameRepeatedInFile || lookup.nameTakenInCourse ? ['LAB_NAME_DUPLICATE'] : [];
  if (lookup.existing) {
    if (lookup.existing.courseId !== courseId) return error('CODE_TAKEN');
    if (lookup.existing.archived) return error('LAB_ARCHIVED');
    return withState('already_exists', { warnings });
  }
  return ok(warnings);
}

// ── Job summary (IMP-004-AC05) ──────────────────────────────────────────────────────────

export type RowStatus = {
  validationStatus: RowState;
  commitStatus: CommitStatus;
  result: 'created' | 'updated' | null;
};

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

export function summarize(rows: RowStatus[]): JobCounts {
  const counts: JobCounts = {
    total: rows.length,
    valid: 0,
    warning: 0,
    error: 0,
    duplicate: 0,
    existing: 0,
    conflict: 0,
    waiting: 0,
    created: 0,
    updated: 0,
    failed: 0,
    denied: 0,
    pending: 0,
  };
  for (const row of rows) {
    if (row.commitStatus === 'committed') {
      if (row.result === 'updated') counts.updated += 1;
      else counts.created += 1;
      continue;
    }
    if (row.commitStatus === 'denied') {
      counts.denied += 1;
      continue;
    }
    if (row.commitStatus === 'failed') counts.failed += 1;
    else counts.pending += 1;
    const key = (
      {
        valid: 'valid',
        warning: 'warning',
        error: 'error',
        duplicate_in_file: 'duplicate',
        already_exists: 'existing',
        conflict_other_lab: 'conflict',
        waiting_registration: 'waiting',
      } as const
    )[row.validationStatus];
    counts[key] += 1;
  }
  return counts;
}

// Complete only when no row is left pending or failed (BR-006).
export function jobState(counts: JobCounts): 'open' | 'partial' | 'completed' {
  if (counts.pending === 0 && counts.failed === 0) return 'completed';
  return counts.created + counts.updated + counts.denied > 0 ? 'partial' : 'open';
}
