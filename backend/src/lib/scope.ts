import type { Firestore, Transaction } from 'firebase-admin/firestore';

import { forbidden } from './errors';

// Scope documents (A-004). Roles are per course; there is no global role field.
// These helpers are called inside the transaction that performs the write, so the scope
// is re-read at commit time and a revoked scope cannot race a privileged write.

export const courseManagerId = (courseId: string, uid: string) => `${courseId}_${uid}`;
export const studentMembershipId = (courseId: string, uid: string) => `${courseId}_${uid}`;
export const assistantAssignmentId = (labId: string, uid: string) => `${labId}_${uid}`;

// Asprak scope for a lab (assistant_assignments/{labId}_{uid}, granted by the Aslab). The
// current assignment decides, so revoking it removes session control immediately (D-015).
export async function requireLabAssistant(db: Firestore, tx: Transaction, labId: string, uid: string) {
  const snap = await tx.get(db.doc(`assistant_assignments/${assistantAssignmentId(labId, uid)}`));
  if (!snap.exists || snap.get('active') !== true) throw forbidden();
}

export async function requireCourseManager(db: Firestore, tx: Transaction, courseId: string, uid: string) {
  const snap = await tx.get(db.doc(`course_managers/${courseManagerId(courseId, uid)}`));
  if (!snap.exists || snap.get('active') !== true) throw forbidden();
}
