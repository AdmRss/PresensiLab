import { FieldValue, type DocumentReference, type Firestore, type Transaction } from 'firebase-admin/firestore';

import { newAuditRef, writeAudit } from '../../lib/audit';
import { conflict, notFound } from '../../lib/errors';
import { requireCourseManager } from '../../lib/scope';
import type { Actor } from '../../middleware/auth';
import { courseRef, labCodeIndexRef, labRef, toLab, type Lab } from './repository';
import type { CreateLabInput, UpdateLabInput } from './schemas';

// LAB-001/005/006. Only an active Aslab (course_managers) of the lab's course may mutate it.
// Policy edits apply to sessions not yet opened: the session policy snapshot is frozen at
// first opening (BR-005), so nothing here touches sessions.

export async function createLab(db: Firestore, actor: Actor, input: CreateLabInput): Promise<Lab> {
  const ref = db.collection('labs').doc(); // ID generated before the transaction
  const codeRef = labCodeIndexRef(db, input.code);

  return db.runTransaction(async (tx) => {
    await requireCourseManager(db, tx, input.courseId, actor.uid);
    const [course, codeDoc] = await Promise.all([tx.get(courseRef(db, input.courseId)), tx.get(codeRef)]);
    if (!course.exists || course.get('archived') === true) throw notFound('Course');
    if (codeDoc.exists) throw conflict('LAB_CODE_TAKEN', 'Lab code already used');

    return writeNewLab(tx, ref, input, actor.uid);
  });
}

// The lab + code-index write shared by POST /labs and CSV import. The caller has checked scope,
// the course and that the code is free inside the same transaction; `ref` was generated before
// the transaction. tx.create fails if the code index already exists, so a retry never duplicates.
export function writeNewLab(tx: Transaction, ref: DocumentReference, input: CreateLabInput, actorUid: string): Lab {
  const now = FieldValue.serverTimestamp();
  const { courseId, code, ...fields } = input;
  tx.create(ref, { courseId, code, ...fields, archived: false, createdBy: actorUid, createdAt: now, updatedAt: now });
  tx.create(labCodeIndexRef(ref.firestore, code), { labId: ref.id, createdAt: now });
  return { id: ref.id, courseId, code, ...fields, archived: false };
}

export async function updateLab(db: Firestore, actor: Actor, labId: string, input: UpdateLabInput): Promise<Lab> {
  const ref = labRef(db, labId);
  return db.runTransaction(async (tx) => {
    const snap = await tx.get(ref);
    if (!snap.exists) throw notFound('Lab');
    const lab = toLab(snap);
    await requireCourseManager(db, tx, lab.courseId, actor.uid);
    if (lab.archived) throw conflict('LAB_ARCHIVED', 'Lab is archived');

    tx.update(ref, { ...input, updatedAt: FieldValue.serverTimestamp() });
    return { ...lab, ...input };
  });
}

export async function archiveLab(db: Firestore, actor: Actor, labId: string, reason: string): Promise<Lab> {
  const ref = labRef(db, labId);
  const auditRef = newAuditRef(db);
  return db.runTransaction(async (tx) => {
    const snap = await tx.get(ref);
    if (!snap.exists) throw notFound('Lab');
    const lab = toLab(snap);
    await requireCourseManager(db, tx, lab.courseId, actor.uid);
    if (lab.archived) return lab; // idempotent

    tx.update(ref, {
      archived: true,
      archivedAt: FieldValue.serverTimestamp(),
      archivedBy: actor.uid,
      archiveReason: reason,
      updatedAt: FieldValue.serverTimestamp(),
    });
    writeAudit(tx, auditRef, { actorUid: actor.uid, action: 'lab.archive', targetId: labId, courseId: lab.courseId, reason });
    return { ...lab, archived: true };
  });
}
