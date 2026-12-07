import type { DocumentSnapshot, Firestore } from 'firebase-admin/firestore';

import { assistantAssignmentId, studentMembershipId } from '../../lib/scope';

export const studentMembershipRef = (db: Firestore, courseId: string, uid: string) =>
  db.doc(`student_memberships/${studentMembershipId(courseId, uid)}`);

export const assistantAssignmentRef = (db: Firestore, labId: string, uid: string) =>
  db.doc(`assistant_assignments/${assistantAssignmentId(labId, uid)}`);

export const activeAssistantAssignmentsInCourse = (db: Firestore, courseId: string, uid: string) =>
  db
    .collection('assistant_assignments')
    .where('courseId', '==', courseId)
    .where('uid', '==', uid)
    .where('active', '==', true)
    .limit(1);

// Sessions listing this Asprak (single-field array index); lab, archive and time are filtered
// in memory by the Asprak transfer (LAB-004, D-037).
export const sessionsListingAsprak = (db: Firestore, uid: string) =>
  db.collection('sessions').where('assignedAsprakUids', 'array-contains', uid);

// Equality filters only (no composite index needed); status and time are filtered in memory.
export const leaveRequestsInLab = (db: Firestore, uid: string, labId: string) =>
  db.collection('leave_requests').where('uid', '==', uid).where('labId', '==', labId);

export type Membership = {
  id: string;
  courseId: string;
  labId: string;
  uid: string;
  active: boolean;
  name: string;
  nim: string;
};

export function toMembership(snap: DocumentSnapshot): Membership {
  const d = snap.data() ?? {};
  return { id: snap.id, courseId: d.courseId, labId: d.labId, uid: d.uid, active: d.active === true, name: d.name, nim: d.nim };
}
