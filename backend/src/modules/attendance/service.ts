import { FieldValue, Timestamp, type Firestore } from 'firebase-admin/firestore';

import type { Clock } from '../../lib/clock';
import { AppError, conflict, notFound, unprocessable } from '../../lib/errors';
import type { Actor } from '../../middleware/auth';
import { studentMembershipRef, toMembership } from '../memberships/repository';
import { sessionRef, toSession } from '../sessions/repository';
import { classify, assessReading } from './reading';
import { attendanceRef, fineRef, leaveRef, recordId } from './repository';
import type { LocationReading } from './schemas';

export type CheckInResult = {
  attendance: {
    id: string;
    sessionId: string;
    status: 'on_time' | 'late';
    checkedInAt: string;
    distanceM: number;
    accuracyM: number;
    fineId: string | null;
  };
  fine: { id: string; amountIdr: number; status: 'unpaid' } | null;
};

// ATT-002/003/008, FIN-001, BR-009/012 (D-004). One transaction: read session, membership,
// attendance and leave; write attendance, withdraw a pending leave, create the fine if late.
// Server receipt time decides lateness and freshness; it is taken once, before the
// transaction, so a contention retry cannot move a check-in across the cutoff.
export async function checkIn(db: Firestore, clock: Clock, actor: Actor, sessionId: string, reading: LocationReading): Promise<CheckInResult> {
  const now = clock.now();
  const id = recordId(sessionId, actor.uid);

  return db.runTransaction(async (tx) => {
    const sessionSnap = await tx.get(sessionRef(db, sessionId));
    if (!sessionSnap.exists) throw notFound('Session');
    const session = toSession(sessionSnap);
    if (session.archived) throw notFound('Session');

    const [membershipSnap, attendanceSnap, leaveSnap] = await Promise.all([
      tx.get(studentMembershipRef(db, session.courseId, actor.uid)),
      tx.get(attendanceRef(db, sessionId, actor.uid)),
      tx.get(leaveRef(db, sessionId, actor.uid)),
    ]);
    // Current membership in the session's lab decides eligibility (A-016).
    const membership = membershipSnap.exists ? toMembership(membershipSnap) : null;
    if (!membership || !membership.active || membership.labId !== session.labId) {
      throw new AppError(403, 'NOT_MEMBER', 'Not a Praktikan of this lab');
    }
    const snapshot = session.policySnapshot;
    if (session.status !== 'open' || !snapshot) throw conflict('SESSION_NOT_OPEN', 'Session is not open');
    if (now.getTime() >= snapshot.endAt.getTime()) throw conflict('SESSION_ENDED', 'Scheduled end has passed');
    if (attendanceSnap.exists) throw conflict('ALREADY_ATTENDED', 'Attendance already recorded');
    if (leaveSnap.exists && leaveSnap.get('status') === 'approved') throw conflict('APPROVED_LEAVE', 'Approved leave for this session');

    const result = assessReading(reading, snapshot, now);
    if (!result.ok) throw unprocessable(result.code, 'Location rejected');

    const status = classify(now, snapshot.startAt, snapshot.gracePeriodMin);
    const at = Timestamp.fromDate(now);
    const late = status === 'late';
    const distanceM = Math.round(result.distanceM * 10) / 10;

    tx.create(attendanceRef(db, sessionId, actor.uid), {
      sessionId,
      courseId: session.courseId,
      labId: session.labId,
      uid: actor.uid,
      name: membership.name,
      nim: membership.nim,
      status,
      source: 'gps',
      checkedInAt: at,
      capturedAt: Timestamp.fromDate(result.capturedAt),
      distanceM,
      accuracyM: result.accuracyM,
      fineId: late ? id : null,
      sessionTitle: session.title,
      sessionStartAt: Timestamp.fromDate(snapshot.startAt),
      createdAt: FieldValue.serverTimestamp(),
    });
    if (late) {
      tx.create(fineRef(db, sessionId, actor.uid), {
        sessionId,
        courseId: session.courseId,
        labId: session.labId,
        uid: actor.uid,
        // Snapshots copied from the attendance written above (Aslab Keuangan reads no join).
        name: membership.name,
        nim: membership.nim,
        attendanceId: id,
        amountIdr: snapshot.fineAmountIdr,
        status: 'unpaid',
        sessionTitle: session.title,
        sessionStartAt: Timestamp.fromDate(snapshot.startAt),
        createdAt: at,
        updatedAt: FieldValue.serverTimestamp(),
      });
    }
    if (leaveSnap.exists && leaveSnap.get('status') === 'pending') {
      tx.update(leaveRef(db, sessionId, actor.uid), { status: 'withdrawn', withdrawnAt: at, withdrawnReason: 'attendance', updatedAt: FieldValue.serverTimestamp() });
    }

    return {
      attendance: { id, sessionId, status, checkedInAt: now.toISOString(), distanceM, accuracyM: result.accuracyM, fineId: late ? id : null },
      fine: late ? { id, amountIdr: snapshot.fineAmountIdr, status: 'unpaid' as const } : null,
    };
  });
}
