import { collection, onSnapshot, query, where, type DocumentData, type DocumentSnapshot } from 'firebase/firestore';

import { getFirebase } from '@/lib/firebase';
import { useLive, type Live } from '@/lib/useLive';
import { toDate } from '@/features/sessions/hooks';

import type { LeaveRequest } from './types';

// Leave listeners matching firestore.rules: owner "uid == me"; Asprak "labId == L &&
// status == pending" (assistsLab). Equality filters only; sorting happens here.

const db = () => getFirebase().db;

export const toLeave = (snap: DocumentSnapshot<DocumentData>): LeaveRequest => {
  const d = snap.data() ?? {};
  return {
    id: snap.id,
    sessionId: d.sessionId,
    courseId: d.courseId,
    labId: d.labId,
    uid: d.uid,
    reason: d.reason ?? '',
    status: d.status,
    aiStatus: d.aiStatus ?? 'pending',
    category: d.category ?? null,
    sentiment: d.sentiment ?? null,
    submittedAt: toDate(d.submittedAt),
    decidedAt: toDate(d.decidedAt),
    updatedAt: toDate(d.updatedAt),
    sessionTitle: d.sessionTitle ?? '',
    sessionStartAt: toDate(d.sessionStartAt),
  };
};

const NO_LEAVES: LeaveRequest[] = [];
const newestFirst = (a: LeaveRequest, b: LeaveRequest) =>
  (b.submittedAt?.getTime() ?? 0) - (a.submittedAt?.getTime() ?? 0);
const soonestFirst = (a: LeaveRequest, b: LeaveRequest) =>
  (a.sessionStartAt?.getTime() ?? 0) - (b.sessionStartAt?.getTime() ?? 0);

export function useMyLeaves(uid: string | undefined): Live<LeaveRequest[]> {
  return useLive(uid ? `my-leaves:${uid}` : null, NO_LEAVES, (next, fail) =>
    onSnapshot(
      query(collection(db(), 'leave_requests'), where('uid', '==', uid)),
      (snap) => next(snap.docs.map(toLeave).sort(newestFirst)),
      fail,
    ),
  );
}

// Asprak leave queue for one assigned lab.
export function useLabLeaveQueue(labId: string | undefined): Live<LeaveRequest[]> {
  return useLive(labId ? `leave-queue:${labId}` : null, NO_LEAVES, (next, fail) =>
    onSnapshot(
      query(
        collection(db(), 'leave_requests'),
        where('labId', '==', labId),
        where('status', '==', 'pending'),
      ),
      (snap) => next(snap.docs.map(toLeave).sort(soonestFirst)),
      fail,
    ),
  );
}
