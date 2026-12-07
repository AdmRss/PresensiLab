import { FieldValue, type DocumentSnapshot, type Firestore } from 'firebase-admin/firestore';

import { newAuditRef, writeAudit } from '../../lib/audit';
import { AppError, conflict, forbidden, notFound } from '../../lib/errors';
import { courseManagerId, requireCourseManager } from '../../lib/scope';
import type { Actor } from '../../middleware/auth';
import { parseBody } from '../../middleware/validate';
import { courseRef, labRef } from '../labs/repository';
import { writeNewLab } from '../labs/service';
import { assistantAssignmentRef, studentMembershipRef } from '../memberships/repository';
import { writeMembership } from '../memberships/service';
import { dbReader, importJobRef, importRowRef, importRowsRef, labLookups, personLookups, txReader, type Reader } from './repository';
import {
  fieldsSchemaFor,
  type CreateImportInput,
  type ImportType,
  type LabRowFields,
  type PatchRowInput,
  type PersonRowFields,
  type RowAction,
  type RowIdsInput,
} from './schemas';
import {
  allowedActions,
  classifyLab,
  classifyPerson,
  duplicateMap,
  isCommittable,
  jobState,
  nextAction,
  normalizeLab,
  normalizePerson,
  repeatedLabNames,
  summarize,
  type Classification,
  type CommitStatus,
  type JobCounts,
  type RowState,
} from './validate';

// IMP-001..004, BR-006. Rows are staged in import_jobs/{jobId}/rows/{rowNumber}; every
// privileged write happens at commit, one transaction per row, after revalidating the row
// against the current documents. Target IDs are deterministic (membership IDs, lab code
// index), so a retried or concurrent commit never duplicates anything (IMP-004-AC03).

export type ImportJob = {
  id: string;
  ownerUid: string;
  courseId: string;
  type: ImportType;
  filename: string;
  state: 'open' | 'partial' | 'completed';
  counts: JobCounts;
};

export type ImportRow = {
  id: string;
  rowNumber: number;
  courseId: string;
  fields: Record<string, string>;
  columnMismatch: boolean;
  validationStatus: RowState;
  errorCode: string | null;
  warnings: string[];
  duplicateOf: number | null;
  conflictLabId: string | null;
  conflictMembershipId: string | null;
  action: RowAction;
  selected: boolean;
  commitStatus: CommitStatus;
  commitError: string | null;
  result: 'created' | 'updated' | null;
  targetId: string | null;
};

export type CommitSummary = { created: number; updated: number; failed: number; waiting: number; denied: number };

type StagedRow = { rowNumber: number; fields: Record<string, string>; columnMismatch: boolean };

const BATCH_SIZE = 200; // well under any Firestore batch limit

const toJob = (snap: DocumentSnapshot): ImportJob => {
  const d = snap.data() ?? {};
  return { id: snap.id, ownerUid: d.ownerUid, courseId: d.courseId, type: d.type, filename: d.filename, state: d.state, counts: d.counts };
};

const toRow = (snap: DocumentSnapshot): ImportRow => {
  const d = snap.data() ?? {};
  return {
    id: snap.id,
    rowNumber: d.rowNumber,
    courseId: d.courseId,
    fields: d.fields ?? {},
    columnMismatch: d.columnMismatch === true,
    validationStatus: d.validationStatus,
    errorCode: d.errorCode ?? null,
    warnings: d.warnings ?? [],
    duplicateOf: d.duplicateOf ?? null,
    conflictLabId: d.conflictLabId ?? null,
    conflictMembershipId: d.conflictMembershipId ?? null,
    action: d.action,
    selected: d.selected === true,
    commitStatus: d.commitStatus,
    commitError: d.commitError ?? null,
    result: d.result ?? null,
    targetId: d.targetId ?? null,
  };
};

const isOpen = (status: CommitStatus) => status === 'pending' || status === 'failed';

const trimFields = (fields: Record<string, string>) =>
  Object.fromEntries(Object.entries(fields).map(([k, v]) => [k, v.trim()]));

const classificationFields = (c: Classification) => ({
  validationStatus: c.state,
  errorCode: c.errorCode,
  warnings: c.warnings,
  duplicateOf: c.duplicateOf,
  conflictLabId: c.conflictLabId,
  conflictMembershipId: c.conflictMembershipId,
});

const actionFields = (action: RowAction) => ({ action, selected: action !== 'deny' });

// Scope outside a transaction (staging only; every privileged write re-checks in its own).
async function assertCourseManager(db: Firestore, courseId: string, uid: string) {
  const snap = await db.doc(`course_managers/${courseManagerId(courseId, uid)}`).get();
  if (!snap.exists || snap.get('active') !== true) throw forbidden();
}

async function loadOwnedJob(db: Firestore, actor: Actor, jobId: string): Promise<ImportJob> {
  const snap = await importJobRef(db, jobId).get();
  if (!snap.exists) throw notFound('Import job');
  const job = toJob(snap);
  await assertCourseManager(db, job.courseId, actor.uid);
  if (job.ownerUid !== actor.uid) throw new AppError(403, 'NOT_JOB_OWNER', 'Only the Aslab who uploaded this file can change it');
  return job;
}

async function readRows(db: Firestore, jobId: string): Promise<{ rows: ImportRow[]; snaps: Map<string, DocumentSnapshot> }> {
  const snap = await importRowsRef(db, jobId).get();
  const rows = snap.docs.map(toRow).sort((a, b) => a.rowNumber - b.rowNumber);
  return { rows, snaps: new Map(snap.docs.map((d) => [d.id, d])) };
}

// Classifies `targets` against current documents; duplicates are judged against `all` rows.
async function classifyRows(
  db: Firestore,
  reader: Reader,
  courseId: string,
  type: ImportType,
  targets: StagedRow[],
  all: StagedRow[],
): Promise<Map<number, Classification>> {
  const duplicates = duplicateMap(type, all);
  const result = new Map<number, Classification>();

  if (type === 'labs') {
    const normalized = targets.map((r) => ({ row: r, n: normalizeLab(r.fields as LabRowFields, r.columnMismatch) }));
    const lookup = await labLookups(db, reader, courseId, normalized.map((x) => x.n.values));
    const repeated = repeatedLabNames(all);
    for (const { row, n } of normalized) {
      result.set(
        row.rowNumber,
        classifyLab(courseId, n, lookup(n.values), duplicates.get(row.rowNumber) ?? null, repeated.has(n.values.name.toLowerCase())),
      );
    }
    return result;
  }

  const normalized = targets.map((r) => ({ row: r, n: normalizePerson(r.fields as PersonRowFields, r.columnMismatch) }));
  const lookup = await personLookups(db, reader, courseId, normalized.map((x) => x.n.values));
  for (const { row, n } of normalized) {
    result.set(row.rowNumber, classifyPerson(type, courseId, n, lookup(n.values), duplicates.get(row.rowNumber) ?? null));
  }
  return result;
}

// Recounts from every row so the job summary always matches the row outcomes (IMP-004-AC05).
async function refreshJob(db: Firestore, jobId: string): Promise<ImportJob> {
  const { rows } = await readRows(db, jobId);
  const counts = summarize(rows);
  const state = jobState(counts);
  const ref = importJobRef(db, jobId);
  await ref.update({ counts, state, updatedAt: FieldValue.serverTimestamp() });
  return toJob(await ref.get());
}

const commitSummary = (c: JobCounts): CommitSummary => ({
  created: c.created,
  updated: c.updated,
  failed: c.failed,
  waiting: c.waiting,
  denied: c.denied,
});

// POST /imports: stage and validate parsed rows (IMP-002/003). Nothing outside the job changes.
export async function createImport(db: Firestore, actor: Actor, input: CreateImportInput) {
  await assertCourseManager(db, input.courseId, actor.uid);
  const course = await courseRef(db, input.courseId).get();
  if (!course.exists || course.get('archived') === true) throw notFound('Course');

  const staged: StagedRow[] = input.rows.map((r) => ({
    rowNumber: r.rowNumber,
    fields: trimFields(r.fields),
    columnMismatch: r.columnMismatch === true,
  }));
  const classes = await classifyRows(db, dbReader(db), input.courseId, input.type, staged, staged);

  const jobRef = db.collection('import_jobs').doc();
  const rows: ImportRow[] = staged.map((r) => {
    const c = classes.get(r.rowNumber) as Classification;
    return {
      id: String(r.rowNumber),
      rowNumber: r.rowNumber,
      courseId: input.courseId,
      fields: r.fields,
      columnMismatch: r.columnMismatch,
      ...classificationFields(c),
      ...actionFields(nextAction(null, null, c.state)),
      commitStatus: 'pending',
      commitError: null,
      result: null,
      targetId: null,
    };
  });

  const now = FieldValue.serverTimestamp();
  for (let i = 0; i < rows.length; i += BATCH_SIZE) {
    const batch = db.batch();
    for (const { id, ...row } of rows.slice(i, i + BATCH_SIZE)) {
      batch.set(importRowRef(db, jobRef.id, id), { ...row, createdAt: now, updatedAt: now });
    }
    await batch.commit();
  }
  // The job document is written last, so a half-staged job is never listed.
  const counts = summarize(rows);
  const job = { ownerUid: actor.uid, courseId: input.courseId, type: input.type, filename: input.filename, state: jobState(counts), counts };
  await jobRef.set({ ...job, createdAt: now, updatedAt: now });
  return { job: { id: jobRef.id, ...job }, rows };
}

// PATCH /imports/:jobId/rows/:rowId: edit fields and/or choose an action; the row is
// revalidated and only actions allowed for its state are accepted (IMP-002-AC02/03).
export async function patchRow(db: Firestore, actor: Actor, jobId: string, rowId: string, input: PatchRowInput) {
  const job = await loadOwnedJob(db, actor, jobId);
  const { rows } = await readRows(db, jobId);
  const row = rows.find((r) => r.id === rowId);
  if (!row) throw notFound('Import row');
  if (!isOpen(row.commitStatus)) throw conflict('ROW_CLOSED', 'Row is already saved or denied');

  let fields = row.fields;
  let columnMismatch = row.columnMismatch;
  if (input.fields) {
    const edited = parseBody(fieldsSchemaFor(job.type).partial().strict(), input.fields) as Record<string, string>;
    fields = { ...fields, ...trimFields(edited) };
    columnMismatch = false; // the Aslab has entered the values by hand
  }
  const staged = rows.map((r) => (r.id === rowId ? { ...r, fields, columnMismatch } : r));
  const target = { rowNumber: row.rowNumber, fields, columnMismatch };
  const c = (await classifyRows(db, dbReader(db), job.courseId, job.type, [target], staged)).get(row.rowNumber) as Classification;

  let action: RowAction;
  if (input.action) {
    if (!allowedActions(c.state).includes(input.action)) throw conflict('ACTION_NOT_ALLOWED', `Action ${input.action} is not allowed for ${c.state}`);
    action = input.action;
  } else {
    action = nextAction(row.action, row.validationStatus, c.state);
  }

  const update = { fields, columnMismatch, ...classificationFields(c), ...actionFields(action), commitStatus: 'pending' as const, commitError: null };
  const ref = importRowRef(db, jobId, rowId);
  await db.runTransaction(async (tx) => {
    const snap = await tx.get(ref);
    if (!snap.exists) throw notFound('Import row');
    if (!isOpen(snap.get('commitStatus') as CommitStatus)) throw conflict('ROW_CLOSED', 'Row is already saved or denied');
    tx.update(ref, { ...update, updatedAt: FieldValue.serverTimestamp() });
  });
  await refreshJob(db, jobId);
  return { ...row, ...update };
}

// POST /imports/:jobId/recheck: revalidate open rows against current accounts and memberships,
// e.g. after a waiting Praktikan registers or a conflicting one was transferred (IMP-004-AC02).
export async function recheckImport(db: Firestore, actor: Actor, jobId: string, input: RowIdsInput) {
  const job = await loadOwnedJob(db, actor, jobId);
  const { rows, snaps } = await readRows(db, jobId);
  const wanted = input.rowIds ? new Set(input.rowIds) : null;
  const targets = rows.filter((r) => isOpen(r.commitStatus) && (!wanted || wanted.has(r.id)));
  const classes = await classifyRows(db, dbReader(db), job.courseId, job.type, targets, rows);

  const updated: ImportRow[] = [];
  try {
    for (let i = 0; i < targets.length; i += BATCH_SIZE) {
      const batch = db.batch();
      for (const row of targets.slice(i, i + BATCH_SIZE)) {
        const c = classes.get(row.rowNumber) as Classification;
        const changes = { ...classificationFields(c), ...actionFields(nextAction(row.action, row.validationStatus, c.state, true)) };
        // Precondition: a row committed or edited meanwhile makes the batch fail instead of
        // overwriting it.
        const snap = snaps.get(row.id) as DocumentSnapshot;
        batch.update(importRowRef(db, jobId, row.id), { ...changes, updatedAt: FieldValue.serverTimestamp() }, { lastUpdateTime: snap.updateTime });
        updated.push({ ...row, ...changes });
      }
      await batch.commit();
    }
  } catch (error) {
    if ((error as { code?: number }).code === 9) throw conflict('ROWS_CHANGED', 'Rows changed while rechecking; try again');
    throw error;
  }
  return { job: await refreshJob(db, jobId), rows: updated };
}

// One row, one transaction: re-read the row and every target document, classify again, then
// write the target, the audit entry and the row outcome together (DATA_MODEL §4).
async function commitRow(db: Firestore, actor: Actor, job: ImportJob, rowId: string, all: StagedRow[]) {
  const rowRef = importRowRef(db, job.id, rowId);
  const newLabRef = job.type === 'labs' ? db.collection('labs').doc() : null; // IDs generated before the transaction
  const auditRef = newAuditRef(db);
  const importAudit = newAuditRef(db);

  await db.runTransaction(async (tx) => {
    const snap = await tx.get(rowRef);
    if (!snap.exists) return;
    const row = toRow(snap);
    if (!isOpen(row.commitStatus)) return; // already saved or denied: idempotent
    await requireCourseManager(db, tx, job.courseId, actor.uid);
    const now = FieldValue.serverTimestamp();

    if (row.action === 'deny') {
      tx.update(rowRef, { commitStatus: 'denied', commitError: null, updatedAt: now });
      return;
    }
    if (!isCommittable(row.validationStatus, row.action)) return; // still waiting for registration

    const reader = txReader(tx);
    const target = { rowNumber: row.rowNumber, fields: row.fields, columnMismatch: row.columnMismatch };
    const c = (await classifyRows(db, reader, job.courseId, job.type, [target], all)).get(row.rowNumber) as Classification;

    // The documents changed since review: record the new state and let the Aslab decide again.
    if (!allowedActions(c.state).includes(row.action)) {
      tx.update(rowRef, {
        ...classificationFields(c),
        ...actionFields(nextAction(null, null, c.state)),
        commitStatus: 'failed',
        commitError: 'STATE_CHANGED',
        updatedAt: now,
      });
      return;
    }

    let result: 'created' | 'updated';
    let targetId: string;
    if (job.type === 'labs') {
      const n = normalizeLab(row.fields as LabRowFields, row.columnMismatch);
      const { code, name, locationLabel, latitude, longitude, radiusM, gracePeriodMin, fineAmountIdr } = n.values;
      const fields = { name, locationLabel, latitude, longitude, radiusM, gracePeriodMin, fineAmountIdr };
      if (row.action === 'insert') {
        targetId = writeNewLab(tx, newLabRef as NonNullable<typeof newLabRef>, { courseId: job.courseId, code, ...fields }, actor.uid).id;
        result = 'created';
      } else {
        const lookup = (await labLookups(db, reader, job.courseId, [n.values]))(n.values);
        targetId = (lookup.existing as NonNullable<typeof lookup.existing>).id;
        tx.update(labRef(db, targetId), { ...fields, updatedAt: now });
        result = 'updated';
      }
    } else {
      const n = normalizePerson(row.fields as PersonRowFields, row.columnMismatch);
      const lookup = (await personLookups(db, reader, job.courseId, [n.values]))(n.values);
      const lab = lookup.lab as NonNullable<typeof lookup.lab>;
      const account = lookup.account as NonNullable<typeof lookup.account>;
      const kind = job.type === 'students' ? 'student' : 'assistant';
      const ref = kind === 'student' ? studentMembershipRef(db, job.courseId, account.uid) : assistantAssignmentRef(db, lab.id, account.uid);
      // Same write as single insert (LAB-002): Asprak rows grant the scoped assignment here.
      result = writeMembership(tx, {
        kind,
        ref,
        lab: { id: lab.id, courseId: job.courseId },
        account,
        actorUid: actor.uid,
        existingActive: row.action === 'update',
        auditRef,
        auditDetails: { jobId: job.id, rowNumber: row.rowNumber },
      });
      targetId = ref.id;
    }

    writeAudit(tx, importAudit, {
      actorUid: actor.uid,
      action: 'import.commit',
      targetId,
      courseId: job.courseId,
      details: { jobId: job.id, rowNumber: row.rowNumber, type: job.type, result },
    });
    tx.update(rowRef, {
      ...classificationFields(c),
      commitStatus: 'committed',
      commitError: null,
      result,
      targetId,
      committedAt: now,
      updatedAt: now,
    });
  });
}

// A row whose transaction threw (e.g. contention) is marked retryable, unless a concurrent
// commit already saved or denied it.
async function markRetryable(db: Firestore, jobId: string, rowId: string) {
  const ref = importRowRef(db, jobId, rowId);
  await db.runTransaction(async (tx) => {
    const snap = await tx.get(ref);
    if (!snap.exists || !isOpen(snap.get('commitStatus') as CommitStatus)) return;
    tx.update(ref, { commitStatus: 'failed', commitError: 'RETRY', updatedAt: FieldValue.serverTimestamp() });
  });
}

// POST /imports/:jobId/commit: commit accepted rows, deny denied rows, keep waiting rows.
// A failing row never blocks the others (IMP-004-AC01) and stays retryable.
export async function commitImport(db: Firestore, actor: Actor, jobId: string, input: RowIdsInput) {
  const job = await loadOwnedJob(db, actor, jobId);
  const { rows } = await readRows(db, jobId);
  const wanted = input.rowIds ? new Set(input.rowIds) : null;
  const targets = rows.filter((r) => isOpen(r.commitStatus) && (!wanted || wanted.has(r.id)));
  // Waiting rows the Aslab has not denied stay pending until they register (BR-006, D-035).
  const committable = targets.filter((r) => isCommittable(r.validationStatus, r.action));

  for (const row of committable) {
    try {
      await commitRow(db, actor, job, row.id, rows);
    } catch (error) {
      if (error instanceof AppError && error.status === 403) throw error; // scope revoked: stop
      await markRetryable(db, jobId, row.id).catch(() => undefined);
    }
  }

  const updated = await refreshJob(db, jobId);
  return { job: updated, summary: commitSummary(updated.counts) };
}
