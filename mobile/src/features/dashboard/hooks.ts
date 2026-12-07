import { collection, onSnapshot, query, Timestamp, where } from 'firebase/firestore';

import { toAttendance, toFine, toSession } from '@/features/sessions/hooks';
import type { AttendanceRecord, Fine, Session } from '@/features/sessions/types';
import { getFirebase } from '@/lib/firebase';
import { useLive, type Live } from '@/lib/useLive';

import type { CourseMember } from './aggregate';
import type { Period } from './period';

// Aslab dashboard listeners (DATA_MODEL §3 "Aslab dashboard"): every query is scoped to the
// managed course and, except the live and member queries, bounded to the chosen period.
// Range queries use the composite indexes in firestore.indexes.json:
// sessions (courseId, startAt), attendance (courseId, sessionStartAt), fines (courseId, paidAt).

const db = () => getFirebase().db;
const NO_SESSIONS: Session[] = [];
const NO_RECORDS: AttendanceRecord[] = [];
const NO_FINES: Fine[] = [];
const NO_MEMBERS: CourseMember[] = [];

const rangeKey = (p: Period) => `${p.start.getTime()}-${p.end.getTime()}`;
const bounds = (field: string, p: Period) =>
  [where(field, '>=', Timestamp.fromDate(p.start)), where(field, '<', Timestamp.fromDate(p.end))] as const;

export function useCourseSessionsInPeriod(courseId: string | null, p: Period): Live<Session[]> {
  return useLive(courseId ? `dash-sessions:${courseId}:${rangeKey(p)}` : null, NO_SESSIONS, (next, fail) =>
    onSnapshot(
      query(collection(db(), 'sessions'), where('courseId', '==', courseId), ...bounds('startAt', p)),
      (snap) => next(snap.docs.map(toSession).filter((s) => !s.archived)),
      fail,
    ),
  );
}

// Sessions open right now, whatever period is selected.
export function useCourseLiveSessions(courseId: string | null): Live<Session[]> {
  return useLive(courseId ? `dash-live:${courseId}` : null, NO_SESSIONS, (next, fail) =>
    onSnapshot(
      query(collection(db(), 'sessions'), where('courseId', '==', courseId), where('status', '==', 'open')),
      (snap) => next(snap.docs.map(toSession).filter((s) => !s.archived)),
      fail,
    ),
  );
}

export function useCourseMembers(courseId: string | null): Live<CourseMember[]> {
  return useLive(courseId ? `dash-members:${courseId}` : null, NO_MEMBERS, (next, fail) =>
    onSnapshot(
      query(collection(db(), 'student_memberships'), where('courseId', '==', courseId), where('active', '==', true)),
      (snap) => next(snap.docs.map((d) => ({ uid: d.get('uid') as string, labId: d.get('labId') as string }))),
      fail,
    ),
  );
}

export function useCourseAttendanceInPeriod(courseId: string | null, p: Period): Live<AttendanceRecord[]> {
  return useLive(courseId ? `dash-attendance:${courseId}:${rangeKey(p)}` : null, NO_RECORDS, (next, fail) =>
    onSnapshot(
      query(collection(db(), 'attendance'), where('courseId', '==', courseId), ...bounds('sessionStartAt', p)),
      (snap) => next(snap.docs.map(toAttendance)),
      fail,
    ),
  );
}

// Paid fines by payment time (only paid fines have paidAt; the status is re-checked in
// collectedFines).
export function useCoursePaidFinesInPeriod(courseId: string | null, p: Period): Live<Fine[]> {
  return useLive(courseId ? `dash-fines:${courseId}:${rangeKey(p)}` : null, NO_FINES, (next, fail) =>
    onSnapshot(
      query(collection(db(), 'fines'), where('courseId', '==', courseId), ...bounds('paidAt', p)),
      (snap) => next(snap.docs.map(toFine)),
      fail,
    ),
  );
}
