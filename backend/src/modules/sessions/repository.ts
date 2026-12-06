import { Timestamp, type DocumentSnapshot, type Firestore } from 'firebase-admin/firestore';

export const sessionRef = (db: Firestore, sessionId: string) => db.doc(`sessions/${sessionId}`);

// Overlap candidates on one Asia/Jakarta day. Equality filters only for the lab query; the
// per-Asprak query (array-contains + equality) has a declared composite index.
export const sessionsOfLabOnDay = (db: Firestore, labId: string, localDate: string) =>
  db.collection('sessions').where('labId', '==', labId).where('localDate', '==', localDate);
export const sessionsOfAsprakOnDay = (db: Firestore, uid: string, localDate: string) =>
  db.collection('sessions').where('assignedAsprakUids', 'array-contains', uid).where('localDate', '==', localDate);

export const recordsOfSession = (db: Firestore, collection: 'attendance' | 'leave_requests' | 'fines', sessionId: string) =>
  db.collection(collection).where('sessionId', '==', sessionId).limit(1);

export type SessionStatus = 'scheduled' | 'open' | 'closed';

// Frozen at first opening (BR-005); reopen and later lab edits never change it.
export type PolicySnapshot = {
  startAt: Date;
  endAt: Date;
  latitude: number;
  longitude: number;
  radiusM: number;
  gracePeriodMin: number;
  fineAmountIdr: number;
  labName: string;
  labCode: string;
  locationLabel: string;
  courseName: string;
};

export type Session = {
  id: string;
  courseId: string;
  labId: string;
  title: string;
  classLabel: string;
  pertemuan: number | null;
  startAt: Date;
  endAt: Date;
  localDate: string;
  assignedAsprakUids: string[];
  status: SessionStatus;
  archived: boolean;
  firstOpenedAt: Date | null;
  closedAt: Date | null;
  policySnapshot: PolicySnapshot | null;
};

const toDate = (value: unknown): Date | null => (value instanceof Timestamp ? value.toDate() : null);

export function toSession(snap: DocumentSnapshot): Session {
  const d = snap.data() ?? {};
  const p = d.policySnapshot;
  return {
    id: snap.id,
    courseId: d.courseId,
    labId: d.labId,
    title: d.title,
    classLabel: d.classLabel,
    pertemuan: typeof d.pertemuan === 'number' ? d.pertemuan : null,
    startAt: toDate(d.startAt) as Date,
    endAt: toDate(d.endAt) as Date,
    localDate: d.localDate,
    assignedAsprakUids: Array.isArray(d.assignedAsprakUids) ? d.assignedAsprakUids : [],
    status: d.status,
    archived: d.archived === true,
    firstOpenedAt: toDate(d.firstOpenedAt),
    closedAt: toDate(d.closedAt),
    policySnapshot: p ? { ...p, startAt: toDate(p.startAt) as Date, endAt: toDate(p.endAt) as Date } : null,
  };
}

// API representation: instants as ISO strings.
export function sessionDto(session: Session) {
  const iso = (d: Date | null) => (d ? d.toISOString() : null);
  return {
    ...session,
    startAt: session.startAt.toISOString(),
    endAt: session.endAt.toISOString(),
    firstOpenedAt: iso(session.firstOpenedAt),
    closedAt: iso(session.closedAt),
    policySnapshot: session.policySnapshot
      ? { ...session.policySnapshot, startAt: iso(session.policySnapshot.startAt), endAt: iso(session.policySnapshot.endAt) }
      : null,
  };
}
