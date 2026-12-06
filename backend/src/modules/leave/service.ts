import { Timestamp, type Firestore } from 'firebase-admin/firestore';

import { newAuditRef, writeAudit } from '../../lib/audit';
import type { Clock } from '../../lib/clock';
import { AppError, conflict, notFound, unprocessable } from '../../lib/errors';
import { requireLabAssistant } from '../../lib/scope';
import type { Actor } from '../../middleware/auth';
import { attendanceRef } from '../attendance/repository';
import { studentMembershipRef, toMembership } from '../memberships/repository';
import { sessionRef, toSession } from '../sessions/repository';
import { leaveDocRef, recordId, toLeave, type Leave } from './repository';

export const AI_RETRY_STALE_MS = 2 * 60 * 1000;

// LEA-001, BR-012: one request per enrolled Praktikan and session, before the scheduled
// start, never resubmitted (the deterministic ID blocks any second request whatever its
// status). Saved with aiStatus=pending; the analysis runs after commit.
export async function submitLeave(db: Firestore, clock: Clock, actor: Actor, sessionId: string, reason: string): Promise<Leave> {
  const now = clock.now();
  const id = recordId(sessionId, actor.uid);
  return db.runTransaction(async (tx) => {
    const sessionSnap = await tx.get(sessionRef(db, sessionId));
    if (!sessionSnap.exists) throw notFound('Session');
    const session = toSession(sessionSnap);
    if (session.archived) throw notFound('Session');

    const [membershipSnap, leaveSnap, attendanceSnap] = await Promise.all([
      tx.get(studentMembershipRef(db, session.courseId, actor.uid)),
      tx.get(leaveDocRef(db, id)),
      tx.get(attendanceRef(db, sessionId, actor.uid)),
    ]);
    const membership = membershipSnap.exists ? toMembership(membershipSnap) : null;
    if (!membership || !membership.active || membership.labId !== session.labId) {
      throw new AppError(403, 'NOT_MEMBER', 'Not a Praktikan of this lab');
    }
    if (now.getTime() >= session.startAt.getTime()) throw unprocessable('LEAVE_CUTOFF', 'Leave closes at the scheduled start');
    if (leaveSnap.exists) throw conflict('LEAVE_ALREADY_EXISTS', 'A leave request already exists for this session');
    if (attendanceSnap.exists) throw conflict('ATTENDANCE_EXISTS', 'Attendance already recorded');

    const at = Timestamp.fromDate(now);
    tx.create(leaveDocRef(db, id), {
      sessionId,
      courseId: session.courseId,
      labId: session.labId,
      uid: actor.uid,
      reason,
      status: 'pending',
      submittedAt: at,
      aiStatus: 'pending',
      sessionTitle: session.title,
      sessionStartAt: Timestamp.fromDate(session.startAt),
      createdAt: at,
      updatedAt: Timestamp.fromDate(now),
    });
    return { id, sessionId, courseId: session.courseId, labId: session.labId, uid: actor.uid, reason, status: 'pending', aiStatus: 'pending', category: null, sentiment: null, updatedAt: now };
  });
}

// LEA-003/004, BR-012: the currently assigned Asprak decides a pending request. Approval and
// check-in read the same attendance and leave documents, so exactly one of them can commit:
// approval writes an `excused` attendance (no fine) and is refused if attendance exists.
// The AI output plays no part in the decision. Rejection is final.
export async function decideLeave(db: Firestore, clock: Clock, actor: Actor, leaveId: string, decision: 'approved' | 'rejected'): Promise<Leave> {
  const now = clock.now();
  const auditRef = newAuditRef(db);
  return db.runTransaction(async (tx) => {
    const leaveSnap = await tx.get(leaveDocRef(db, leaveId));
    if (!leaveSnap.exists) throw notFound('Leave request');
    const leave = toLeave(leaveSnap);
    await requireLabAssistant(db, tx, leave.labId, actor.uid);
    const [attendanceSnap, membershipSnap, sessionSnap] = await Promise.all([
      tx.get(attendanceRef(db, leave.sessionId, leave.uid)),
      tx.get(studentMembershipRef(db, leave.courseId, leave.uid)),
      tx.get(sessionRef(db, leave.sessionId)),
    ]);
    if (leave.status !== 'pending') throw conflict('LEAVE_NOT_PENDING', 'Leave request is no longer pending');

    const at = Timestamp.fromDate(now);
    if (decision === 'approved') {
      if (attendanceSnap.exists) throw conflict('ATTENDANCE_EXISTS', 'Attendance already recorded');
      const membership = membershipSnap.exists ? toMembership(membershipSnap) : null;
      const session = sessionSnap.exists ? toSession(sessionSnap) : null;
      tx.create(attendanceRef(db, leave.sessionId, leave.uid), {
        sessionId: leave.sessionId,
        courseId: leave.courseId,
        labId: leave.labId,
        uid: leave.uid,
        name: membership?.name ?? '',
        nim: membership?.nim ?? '',
        status: 'excused',
        source: 'leave',
        leaveId,
        checkedInAt: null,
        fineId: null,
        sessionTitle: leaveSnap.get('sessionTitle') ?? session?.title ?? '',
        sessionStartAt: leaveSnap.get('sessionStartAt') ?? (session ? Timestamp.fromDate(session.startAt) : null),
        createdAt: at,
      });
    }
    tx.update(leaveDocRef(db, leaveId), { status: decision, decidedAt: at, decidedBy: actor.uid, updatedAt: at });
    writeAudit(tx, auditRef, { actorUid: actor.uid, action: 'leave.decide', targetId: leaveId, courseId: leave.courseId, details: { decision } });
    return { ...leave, status: decision };
  });
}

// LEA-002 retry by the assigned Asprak: allowed after a failure, or when an analysis has been
// pending for over two minutes (the server stopped mid-analysis). Staleness is measured on the
// server clock (`updatedAt` is written from it on submit and retry). Marks it pending again;
// the caller then runs the analysis.
export async function markAnalysisRetry(db: Firestore, clock: Clock, actor: Actor, leaveId: string): Promise<Leave> {
  const now = clock.now();
  return db.runTransaction(async (tx) => {
    const snap = await tx.get(leaveDocRef(db, leaveId));
    if (!snap.exists) throw notFound('Leave request');
    const leave = toLeave(snap);
    await requireLabAssistant(db, tx, leave.labId, actor.uid);
    const stale = leave.aiStatus === 'pending' && (!leave.updatedAt || now.getTime() - leave.updatedAt.getTime() > AI_RETRY_STALE_MS);
    if (leave.aiStatus !== 'failed' && !stale) throw conflict('AI_NOT_RETRYABLE', 'Analysis is not in a failed state');
    tx.update(leaveDocRef(db, leaveId), { aiStatus: 'pending', updatedAt: Timestamp.fromDate(now) });
    return { ...leave, aiStatus: 'pending' };
  });
}
