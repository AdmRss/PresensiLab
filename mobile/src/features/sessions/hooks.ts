import {
  collection,
  doc,
  onSnapshot,
  query,
  Timestamp,
  where,
  type DocumentData,
  type DocumentSnapshot,
} from 'firebase/firestore';
import { useEffect, useState } from 'react';

import { getFirebase } from '@/lib/firebase';
import { useLive, type Live } from '@/lib/useLive';

import type { RosterMember } from './roster';
import type { AttendanceRecord, Fine, PolicySnapshot, Session } from './types';

// Scoped listeners for sessions, attendance and fines. Each query matches firestore.rules:
// sessions by any signed-in user; attendance by owner (uid), Asprak (sessionId + labId) or
// Aslab (courseId + sessionId); fines by owner. Equality filters only (no composite index);
// sorting happens here.

export const toDate = (v: unknown): Date | null => (v instanceof Timestamp ? v.toDate() : null);
const db = () => getFirebase().db;

export function toSession(snap: DocumentSnapshot<DocumentData>): Session {
  const d = snap.data() ?? {};
  const p = d.policySnapshot as Record<string, unknown> | undefined;
  return {
    id: snap.id,
    courseId: d.courseId,
    labId: d.labId,
    title: d.title,
    classLabel: d.classLabel,
    pertemuan: typeof d.pertemuan === 'number' ? d.pertemuan : null,
    startAt: toDate(d.startAt) ?? new Date(0),
    endAt: toDate(d.endAt) ?? new Date(0),
    localDate: d.localDate,
    status: d.status,
    archived: d.archived === true,
    firstOpenedAt: toDate(d.firstOpenedAt),
    policySnapshot: p
      ? ({ ...p, startAt: toDate(p.startAt), endAt: toDate(p.endAt) } as PolicySnapshot)
      : null,
  };
}

export const toAttendance = (snap: DocumentSnapshot<DocumentData>): AttendanceRecord => {
  const d = snap.data() ?? {};
  return {
    id: snap.id,
    sessionId: d.sessionId,
    labId: d.labId,
    courseId: d.courseId,
    uid: d.uid,
    name: d.name ?? '',
    nim: d.nim ?? '',
    status: d.status,
    checkedInAt: toDate(d.checkedInAt),
    distanceM: typeof d.distanceM === 'number' ? d.distanceM : null,
    accuracyM: typeof d.accuracyM === 'number' ? d.accuracyM : null,
    fineId: d.fineId ?? null,
    sessionTitle: d.sessionTitle ?? '',
    sessionStartAt: toDate(d.sessionStartAt),
  };
};

export const toFine = (snap: DocumentSnapshot<DocumentData>): Fine => {
  const d = snap.data() ?? {};
  return {
    id: snap.id,
    sessionId: d.sessionId,
    courseId: d.courseId,
    labId: d.labId,
    name: d.name ?? '',
    nim: d.nim ?? '',
    amountIdr: d.amountIdr,
    status: d.status,
    activeAttemptId: d.activeAttemptId ?? null,
    paidAt: toDate(d.paidAt),
    sessionTitle: d.sessionTitle ?? '',
    sessionStartAt: toDate(d.sessionStartAt),
    createdAt: toDate(d.createdAt),
  };
};

const NO_SESSIONS: Session[] = [];
const NO_RECORDS: AttendanceRecord[] = [];
const NO_FINES: Fine[] = [];
const NO_MEMBERS: RosterMember[] = [];
const byStart = (a: Session, b: Session) => a.startAt.getTime() - b.startAt.getTime();

// Non-archived sessions of several labs (Praktikan: own lab; Asprak: assigned labs).
export function useLabsSessions(labIds: string[]): Live<Session[]> {
  const ids = [...new Set(labIds)].sort();
  const key = ids.length ? `sessions:${ids.join(',')}` : null;
  return useLive(key, NO_SESSIONS, (next, fail) => {
    const perLab = new Map<string, Session[]>();
    const unsubscribes = ids.map((labId) =>
      onSnapshot(
        query(
          collection(db(), 'sessions'),
          where('labId', '==', labId),
          where('archived', '==', false),
        ),
        (snap) => {
          perLab.set(labId, snap.docs.map(toSession));
          if (perLab.size === ids.length) next([...perLab.values()].flat().sort(byStart));
        },
        fail,
      ),
    );
    return () => unsubscribes.forEach((u) => u());
  });
}

export function useSession(sessionId: string | undefined): Live<Session | null> {
  return useLive<Session | null>(sessionId ?? null, null, (next, fail) =>
    onSnapshot(
      doc(db(), 'sessions', sessionId!),
      (s) => next(s.exists() ? toSession(s) : null),
      fail,
    ),
  );
}

export type RecordScope = { by: 'lab'; labId: string } | { by: 'course'; courseId: string };

// Session roster records: the Asprak filters on labId, the Aslab on courseId (rules).
export function useSessionRecords(
  sessionId: string | undefined,
  scope: RecordScope | null,
): Live<AttendanceRecord[]> {
  // Plain values (no property access on scope inside the callback): the React Compiler may
  // hoist such reads into render, where scope can still be null.
  const field = scope?.by === 'lab' ? 'labId' : 'courseId';
  const value = scope ? (scope.by === 'lab' ? scope.labId : scope.courseId) : null;
  const key = sessionId && value ? `attendance:${sessionId}:${field}:${value}` : null;
  return useLive(key, NO_RECORDS, (next, fail) =>
    onSnapshot(
      query(
        collection(db(), 'attendance'),
        where('sessionId', '==', sessionId),
        where(field, '==', value),
      ),
      (snap) => next(snap.docs.map(toAttendance)),
      fail,
    ),
  );
}

// Asprak roster source: active members of the lab (rule: assistsLab(labId)).
export function useLabMembers(labId: string | undefined): Live<RosterMember[]> {
  return useLive(labId ? `members:${labId}` : null, NO_MEMBERS, (next, fail) =>
    onSnapshot(
      query(
        collection(db(), 'student_memberships'),
        where('labId', '==', labId),
        where('active', '==', true),
      ),
      (snap) =>
        next(snap.docs.map((d) => ({ uid: d.get('uid'), name: d.get('name'), nim: d.get('nim') }))),
      fail,
    ),
  );
}

// Own attendance for one session, by deterministic ID (readable before it exists).
export function useMyAttendance(
  sessionId: string | undefined,
  uid: string | undefined,
): Live<AttendanceRecord | null> {
  const key = sessionId && uid ? `${sessionId}_${uid}` : null;
  return useLive<AttendanceRecord | null>(key, null, (next, fail) =>
    onSnapshot(
      doc(db(), 'attendance', key!),
      (s) => next(s.exists() ? toAttendance(s) : null),
      fail,
    ),
  );
}

export function useMyAttendanceList(uid: string | undefined): Live<AttendanceRecord[]> {
  return useLive(uid ? `my-attendance:${uid}` : null, NO_RECORDS, (next, fail) =>
    onSnapshot(
      query(collection(db(), 'attendance'), where('uid', '==', uid)),
      (snap) =>
        next(
          snap.docs
            .map(toAttendance)
            .sort(
              (a, b) => (b.sessionStartAt?.getTime() ?? 0) - (a.sessionStartAt?.getTime() ?? 0),
            ),
        ),
      fail,
    ),
  );
}

export function useMyFines(uid: string | undefined): Live<Fine[]> {
  return useLive(uid ? `my-fines:${uid}` : null, NO_FINES, (next, fail) =>
    onSnapshot(
      query(collection(db(), 'fines'), where('uid', '==', uid)),
      (snap) =>
        next(
          snap.docs
            .map(toFine)
            .sort((a, b) => (b.createdAt?.getTime() ?? 0) - (a.createdAt?.getTime() ?? 0)),
        ),
      fail,
    ),
  );
}

// Re-renders every `intervalMs` so time-based states (WAKTU HABIS, opening window) update.
export function useNow(intervalMs = 15_000): Date {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const id = setInterval(() => setNow(new Date()), intervalMs);
    return () => clearInterval(id);
  }, [intervalMs]);
  return now;
}
