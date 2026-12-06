import type { DocumentSnapshot, Firestore } from 'firebase-admin/firestore';

import { recordId } from '../attendance/repository';

export const leaveDocRef = (db: Firestore, leaveId: string) => db.doc(`leave_requests/${leaveId}`);
export { recordId };

export type LeaveStatus = 'pending' | 'approved' | 'rejected' | 'withdrawn';
export type AiStatus = 'pending' | 'completed' | 'failed';

export type Leave = {
  id: string;
  sessionId: string;
  courseId: string;
  labId: string;
  uid: string;
  reason: string;
  status: LeaveStatus;
  aiStatus: AiStatus;
  category: string | null;
  sentiment: string | null;
  updatedAt: Date | null;
};

export function toLeave(snap: DocumentSnapshot): Leave {
  const d = snap.data() ?? {};
  return {
    id: snap.id,
    sessionId: d.sessionId,
    courseId: d.courseId,
    labId: d.labId,
    uid: d.uid,
    reason: d.reason,
    status: d.status,
    aiStatus: d.aiStatus,
    category: d.category ?? null,
    sentiment: d.sentiment ?? null,
    updatedAt: d.updatedAt?.toDate?.() ?? null,
  };
}

// API view: the reason stays in Firestore (scoped reads); responses carry status fields only.
export const leaveDto = (l: Leave) => ({
  id: l.id,
  sessionId: l.sessionId,
  status: l.status,
  aiStatus: l.aiStatus,
  category: l.category,
  sentiment: l.sentiment,
});
