import type { DocumentReference, DocumentSnapshot, Firestore, Query, QuerySnapshot, Transaction } from 'firebase-admin/firestore';

import { courseRef, labCodeIndexRef, labRef } from '../labs/repository';
import { assistantAssignmentRef, studentMembershipRef } from '../memberships/repository';
import { nimIndexRef, userRef } from '../profiles/repository';
import type { Account, LabLookup, LabRef, LabValues, PersonLookup, PersonValues } from './validate';

export const importJobRef = (db: Firestore, jobId: string) => db.doc(`import_jobs/${jobId}`);
export const importRowsRef = (db: Firestore, jobId: string) => db.collection(`import_jobs/${jobId}/rows`);
export const importRowRef = (db: Firestore, jobId: string, rowId: string) => db.doc(`import_jobs/${jobId}/rows/${rowId}`);

// The same lookups run in bulk (review) and inside one row's transaction (commit), so they
// read through this small interface.
export type Reader = {
  getAll: (refs: DocumentReference[]) => Promise<DocumentSnapshot[]>;
  query: (q: Query) => Promise<QuerySnapshot>;
};

export const dbReader = (db: Firestore): Reader => ({
  getAll: async (refs) => (refs.length === 0 ? [] : db.getAll(...refs)),
  query: (q) => q.get(),
});

export const txReader = (tx: Transaction): Reader => ({
  getAll: async (refs) => (refs.length === 0 ? [] : tx.getAll(...refs)),
  query: (q) => tx.get(q),
});

const unique = <T>(items: T[]) => [...new Set(items)];
// Same shapes as codeSchema / nimSchema (lib/normalize.ts).
const VALID_CODE = /^[A-Z0-9-]{2,20}$/;
const VALID_NIM = /^[A-Z0-9.-]{3,30}$/;

async function labsByCode(db: Firestore, reader: Reader, codes: string[]): Promise<Map<string, LabRef>> {
  // Only well-formed codes can be document IDs (a stray '/' would change the path).
  const codeList = unique(codes.filter((c) => VALID_CODE.test(c)));
  const indexes = await reader.getAll(codeList.map((c) => labCodeIndexRef(db, c)));
  const labIds = indexes.map((s) => (s.exists ? (s.get('labId') as string | undefined) : undefined));
  const ids = unique(labIds.filter((id): id is string => Boolean(id)));
  const labs = await reader.getAll(ids.map((id) => labRef(db, id)));
  const byId = new Map(
    labs.filter((s) => s.exists).map((s) => [s.id, { id: s.id, courseId: s.get('courseId') as string, archived: s.get('archived') === true }]),
  );
  const result = new Map<string, LabRef>();
  codeList.forEach((code, i) => {
    const lab = labIds[i] ? byId.get(labIds[i]) : undefined;
    if (lab) result.set(code, lab);
  });
  return result;
}

// Reads every document the person classifier needs for the given rows.
export async function personLookups(
  db: Firestore,
  reader: Reader,
  courseId: string,
  rows: PersonValues[],
): Promise<(values: PersonValues) => PersonLookup> {
  const labs = await labsByCode(db, reader, rows.map((r) => r.labCode));

  const nims = unique(rows.map((r) => r.nim).filter((n) => VALID_NIM.test(n)));
  const indexes = await reader.getAll(nims.map((n) => nimIndexRef(db, n)));
  const uidByNim = new Map<string, string>();
  indexes.forEach((s, i) => {
    const uid = s.exists ? (s.get('uid') as string | undefined) : undefined;
    if (uid) uidByNim.set(nims[i] as string, uid);
  });
  const uids = unique([...uidByNim.values()]);
  const users = await reader.getAll(uids.map((uid) => userRef(db, uid)));
  const accounts = new Map<string, Account>();
  users.forEach((s) => {
    if (!s.exists) return;
    accounts.set(s.id, {
      uid: s.id,
      name: (s.get('name') as string) ?? '',
      nim: (s.get('nim') as string) ?? '',
      email: (s.get('email') as string | null | undefined) ?? null,
    });
  });

  const memberships = await reader.getAll(uids.map((uid) => studentMembershipRef(db, courseId, uid)));
  const membershipByUid = new Map(
    memberships
      .filter((s) => s.exists)
      .map((s) => [s.get('uid') as string, { id: s.id, labId: s.get('labId') as string, active: s.get('active') === true }]),
  );

  const pairs = unique(
    rows.flatMap((r) => {
      const uid = uidByNim.get(r.nim);
      const lab = labs.get(r.labCode);
      return uid && lab ? [`${lab.id}_${uid}`] : [];
    }),
  );
  const assignments = await reader.getAll(pairs.map((id) => db.doc(`assistant_assignments/${id}`)));
  const activeAssignments = new Set(assignments.filter((s) => s.exists && s.get('active') === true).map((s) => s.id));

  // All active Asprak of the course (a small set): one query serves every row.
  const courseAssistants = await reader.query(
    db.collection('assistant_assignments').where('courseId', '==', courseId).where('active', '==', true),
  );
  const assistantUids = new Set(courseAssistants.docs.map((d) => d.get('uid') as string));

  return (values) => {
    const uid = uidByNim.get(values.nim);
    const account = uid ? (accounts.get(uid) ?? null) : null;
    const lab = labs.get(values.labCode) ?? null;
    return {
      lab,
      account,
      membership: account ? (membershipByUid.get(account.uid) ?? null) : null,
      assignedHere: Boolean(account && lab && activeAssignments.has(assistantAssignmentRef(db, lab.id, account.uid).id)),
      assistantInCourse: Boolean(account && assistantUids.has(account.uid)),
    };
  };
}

export async function labLookups(
  db: Firestore,
  reader: Reader,
  courseId: string,
  rows: LabValues[],
): Promise<(values: LabValues) => LabLookup> {
  const [course] = await reader.getAll([courseRef(db, courseId)]);
  const courseCode = course?.exists ? ((course.get('code') as string | undefined) ?? null) : null;
  const labs = await labsByCode(db, reader, rows.map((r) => r.code));
  const courseLabs = await reader.query(db.collection('labs').where('courseId', '==', courseId));
  const namesByCode = courseLabs.docs.map((d) => ({
    code: d.get('code') as string,
    name: String(d.get('name') ?? '').trim().replace(/\s+/g, ' ').toLowerCase(),
  }));

  return (values) => ({
    courseCode,
    existing: labs.get(values.code) ?? null,
    nameTakenInCourse: namesByCode.some((l) => l.code !== values.code && l.name === values.name.toLowerCase()),
  });
}
