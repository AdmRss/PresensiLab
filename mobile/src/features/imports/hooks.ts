import { collection, doc, onSnapshot, query, where, type DocumentData, type DocumentSnapshot } from 'firebase/firestore';

import { toDate } from '@/features/sessions/hooks';
import { getFirebase } from '@/lib/firebase';
import { useLive, type Live } from '@/lib/useLive';

import type { ImportJob, ImportRow } from './types';

// Staged imports of the active course (firestore.rules: Aslab of that course; every query
// filters on courseId). Rows change only after the server commits a PATCH, recheck or commit.

const db = () => getFirebase().db;

const toJob = (snap: DocumentSnapshot<DocumentData>): ImportJob => {
  const d = snap.data() ?? {};
  return {
    id: snap.id,
    ownerUid: d.ownerUid,
    courseId: d.courseId,
    type: d.type,
    filename: d.filename ?? '',
    state: d.state,
    counts: d.counts,
    createdAt: toDate(d.createdAt),
  };
};

const toRow = (snap: DocumentSnapshot<DocumentData>): ImportRow => {
  const d = snap.data() ?? {};
  return {
    id: snap.id,
    rowNumber: d.rowNumber,
    fields: d.fields ?? {},
    validationStatus: d.validationStatus,
    errorCode: d.errorCode ?? null,
    warnings: d.warnings ?? [],
    duplicateOf: d.duplicateOf ?? null,
    conflictLabId: d.conflictLabId ?? null,
    conflictMembershipId: d.conflictMembershipId ?? null,
    action: d.action,
    commitStatus: d.commitStatus,
    commitError: d.commitError ?? null,
    result: d.result ?? null,
  };
};

const NO_JOBS: ImportJob[] = [];
const NO_ROWS: ImportRow[] = [];

export function useImportJobs(courseId: string | null): Live<ImportJob[]> {
  return useLive(courseId ? `import-jobs:${courseId}` : null, NO_JOBS, (next, fail) =>
    onSnapshot(
      query(collection(db(), 'import_jobs'), where('courseId', '==', courseId)),
      (snap) =>
        next(snap.docs.map(toJob).sort((a, b) => (b.createdAt?.getTime() ?? 0) - (a.createdAt?.getTime() ?? 0))),
      fail,
    ),
  );
}

export function useImportJob(jobId: string | undefined): Live<ImportJob | null> {
  return useLive<ImportJob | null>(jobId ? `import-job:${jobId}` : null, null, (next, fail) =>
    onSnapshot(doc(db(), 'import_jobs', jobId as string), (snap) => next(snap.exists() ? toJob(snap) : null), fail),
  );
}

// Up to 500 rows (MAX_IMPORT_ROWS); the list virtualizes rendering.
export function useImportRows(jobId: string | undefined, courseId: string | undefined): Live<ImportRow[]> {
  const key = jobId && courseId ? `import-rows:${jobId}:${courseId}` : null;
  return useLive(key, NO_ROWS, (next, fail) =>
    onSnapshot(
      query(collection(db(), 'import_jobs', jobId as string, 'rows'), where('courseId', '==', courseId)),
      (snap) => next(snap.docs.map(toRow).sort((a, b) => a.rowNumber - b.rowNumber)),
      fail,
    ),
  );
}
