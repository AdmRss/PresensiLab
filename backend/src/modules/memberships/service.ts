import { FieldValue, Timestamp, type DocumentReference, type Firestore, type Transaction } from 'firebase-admin/firestore';

import { newAuditRef, writeAudit } from '../../lib/audit';
import type { Clock } from '../../lib/clock';
import { conflict, notFound, unprocessable } from '../../lib/errors';
import { requireCourseManager } from '../../lib/scope';
import type { Actor } from '../../middleware/auth';
import { labRef, toLab, type Lab } from '../labs/repository';
import { nimIndexRef, userRef } from '../profiles/repository';
import {
  activeAssistantAssignmentsInCourse,
  assistantAssignmentRef,
  leaveRequestsInLab,
  sessionsListingAsprak,
  studentMembershipRef,
  toMembership,
  type Membership,
} from './repository';
import type { InsertByNimInput, TransferInput } from './schemas';

export type InsertResult = { membership: Membership; result: 'created' | 'updated' };

// Reads the lab, checks the actor manages its course and that it is not archived.
async function loadManagedActiveLab(db: Firestore, tx: Transaction, actor: Actor, labId: string): Promise<Lab> {
  const snap = await tx.get(labRef(db, labId));
  if (!snap.exists) throw notFound('Lab');
  const lab = toLab(snap);
  await requireCourseManager(db, tx, lab.courseId, actor.uid);
  if (lab.archived) throw conflict('LAB_ARCHIVED', 'Lab is archived');
  return lab;
}

// Resolves a registered account by NIM. Unregistered NIMs never get access (BR-001).
async function loadAccountByNim(db: Firestore, tx: Transaction, nim: string) {
  const index = await tx.get(nimIndexRef(db, nim));
  const uid = index.get('uid') as string | undefined;
  if (!index.exists || !uid) throw unprocessable('ACCOUNT_NOT_FOUND', 'No registered account for this NIM');
  const user = await tx.get(userRef(db, uid));
  if (!user.exists) throw unprocessable('ACCOUNT_NOT_FOUND', 'No registered account for this NIM');
  return { uid, name: user.get('name') as string, nim: user.get('nim') as string };
}

export type MembershipWrite = {
  kind: 'student' | 'assistant';
  ref: DocumentReference;
  lab: { id: string; courseId: string };
  account: { uid: string; name: string; nim: string };
  actorUid: string;
  existingActive: boolean;
  auditRef: DocumentReference;
  auditDetails?: Record<string, string | number | boolean | null>;
};

// The membership/assignment write shared by single insert (LAB-002) and CSV import (IMP-004).
// The caller has already done every read and rule check inside the same transaction. An
// existing active record is only refreshed (explicit update); a new one is audited.
export function writeMembership(tx: Transaction, w: MembershipWrite): 'created' | 'updated' {
  const now = FieldValue.serverTimestamp();
  if (w.existingActive) {
    tx.update(w.ref, { name: w.account.name, nim: w.account.nim, updatedAt: now });
    return 'updated';
  }
  const doc = { courseId: w.lab.courseId, labId: w.lab.id, uid: w.account.uid, active: true, name: w.account.name, nim: w.account.nim };
  tx.set(w.ref, { ...doc, [w.kind === 'student' ? 'addedBy' : 'assignedBy']: w.actorUid, createdAt: now, updatedAt: now });
  writeAudit(tx, w.auditRef, {
    actorUid: w.actorUid,
    action: w.kind === 'student' ? 'student.insert' : 'assistant.assign',
    targetId: w.ref.id,
    courseId: w.lab.courseId,
    details: { labId: w.lab.id, uid: w.account.uid, ...w.auditDetails },
  });
  return 'created';
}

// LAB-002: Aslab inserts one Praktikan into a managed lab. One active lab per course per
// student ({courseId}_{uid}); a student in another lab must be transferred instead.
export async function insertStudent(db: Firestore, actor: Actor, labId: string, input: InsertByNimInput): Promise<InsertResult> {
  const auditRef = newAuditRef(db);
  return db.runTransaction(async (tx) => {
    const lab = await loadManagedActiveLab(db, tx, actor, labId);
    const account = await loadAccountByNim(db, tx, input.nim);
    const ref = studentMembershipRef(db, lab.courseId, account.uid);
    const [existing, assistantInCourse] = await Promise.all([
      tx.get(ref),
      tx.get(activeAssistantAssignmentsInCourse(db, lab.courseId, account.uid)),
    ]);

    if (!assistantInCourse.empty) throw conflict('ROLE_CONFLICT', 'Account is an Asprak in this course');

    const active = existing.exists && existing.get('active') === true;
    if (active) {
      if (existing.get('labId') !== lab.id) throw conflict('CONFLICT_OTHER_LAB', 'Student is in another lab; use transfer');
      if (!input.update) throw conflict('ALREADY_EXISTS', 'Student is already in this lab');
    }
    const result = writeMembership(tx, { kind: 'student', ref, lab, account, actorUid: actor.uid, existingActive: active, auditRef });
    const membership = { courseId: lab.courseId, labId: lab.id, uid: account.uid, active: true, name: account.name, nim: account.nim };
    return { membership: { id: ref.id, ...membership }, result };
  });
}

// LAB-002 + AUTH-003: inserting an Asprak grants scoped Asprak authority for that lab only.
// A Praktikan of the same course cannot also be its Asprak (BR-001).
export async function insertAssistant(db: Firestore, actor: Actor, labId: string, input: InsertByNimInput): Promise<InsertResult> {
  const auditRef = newAuditRef(db);
  return db.runTransaction(async (tx) => {
    const lab = await loadManagedActiveLab(db, tx, actor, labId);
    const account = await loadAccountByNim(db, tx, input.nim);
    const ref = assistantAssignmentRef(db, lab.id, account.uid);
    const [existing, studentInCourse] = await Promise.all([tx.get(ref), tx.get(studentMembershipRef(db, lab.courseId, account.uid))]);

    if (studentInCourse.exists && studentInCourse.get('active') === true) {
      throw conflict('ROLE_CONFLICT', 'Account is a Praktikan in this course');
    }

    const active = existing.exists && existing.get('active') === true;
    if (active && !input.update) throw conflict('ALREADY_EXISTS', 'Asprak is already assigned to this lab');
    const result = writeMembership(tx, { kind: 'assistant', ref, lab, account, actorUid: actor.uid, existingActive: active, auditRef });
    const assignment = { courseId: lab.courseId, labId: lab.id, uid: account.uid, active: true, name: account.name, nim: account.nim };
    return { membership: { id: ref.id, ...assignment }, result };
  });
}

// LAB-003 / A-007: prospective transfer within one course. Schedules and historical records
// (attendance, leave, fines) keep their own labId. Refused while the student has a pending or
// approved leave request for a future session in the old lab.
export async function transferStudent(
  db: Firestore,
  clock: Clock,
  actor: Actor,
  membershipId: string,
  input: TransferInput,
): Promise<Membership> {
  const ref = db.doc(`student_memberships/${membershipId}`);
  const auditRef = newAuditRef(db);
  return db.runTransaction(async (tx) => {
    const snap = await tx.get(ref);
    if (!snap.exists || snap.get('active') !== true) throw notFound('Membership');
    const membership = toMembership(snap);
    await requireCourseManager(db, tx, membership.courseId, actor.uid);

    const target = await tx.get(labRef(db, input.targetLabId));
    if (!target.exists) throw notFound('Target lab');
    const targetLab = toLab(target);
    if (targetLab.courseId !== membership.courseId) throw unprocessable('DIFFERENT_COURSE', 'Target lab is in another course');
    if (targetLab.archived) throw conflict('LAB_ARCHIVED', 'Target lab is archived');
    if (targetLab.id === membership.labId) throw conflict('SAME_LAB', 'Student is already in this lab');

    const now = Timestamp.fromDate(clock.now());
    const leaves = await tx.get(leaveRequestsInLab(db, membership.uid, membership.labId));
    const blocking = leaves.docs.some((doc) => {
      const status = doc.get('status');
      const start = doc.get('sessionStartAt') as Timestamp | undefined;
      return (status === 'pending' || status === 'approved') && start !== undefined && start.toMillis() > now.toMillis();
    });
    if (blocking) throw conflict('ACTIVE_LEAVE_IN_OLD_LAB', 'Pending or approved leave for a future session in the current lab');

    tx.update(ref, { labId: targetLab.id, transferredAt: FieldValue.serverTimestamp(), updatedAt: FieldValue.serverTimestamp() });
    writeAudit(tx, auditRef, {
      actorUid: actor.uid,
      action: 'membership.transfer',
      targetId: membershipId,
      courseId: membership.courseId,
      reason: input.reason,
      details: { fromLabId: membership.labId, toLabId: targetLab.id, uid: membership.uid },
    });
    return { ...membership, labId: targetLab.id };
  });
}

// LAB-004 / D-037: prospective Asprak transfer within one course. The source assignment is
// ended and the target assignment created (or reactivated) in one transaction; sessions,
// attendance and leave keep their labId and assignedAsprakUids. Session control follows the
// current assignment (requireLabAssistant, rules assistsLab), so access moves with it.
// Refused while the Asprak is listed on an unfinished, non-archived session of the old lab
// (owner rule): those sessions would otherwise be left without their Asprak.
export async function transferAssistant(
  db: Firestore,
  clock: Clock,
  actor: Actor,
  assignmentId: string,
  input: TransferInput,
): Promise<Membership> {
  const ref = db.doc(`assistant_assignments/${assignmentId}`);
  const auditRef = newAuditRef(db);
  return db.runTransaction(async (tx) => {
    const snap = await tx.get(ref);
    if (!snap.exists || snap.get('active') !== true) throw notFound('Assignment');
    const assignment = toMembership(snap);
    await requireCourseManager(db, tx, assignment.courseId, actor.uid);

    const target = await tx.get(labRef(db, input.targetLabId));
    if (!target.exists) throw notFound('Target lab');
    const targetLab = toLab(target);
    if (targetLab.courseId !== assignment.courseId) throw unprocessable('DIFFERENT_COURSE', 'Target lab is in another course');
    if (targetLab.archived) throw conflict('LAB_ARCHIVED', 'Target lab is archived');
    if (targetLab.id === assignment.labId) throw conflict('SAME_LAB', 'Asprak is already in this lab');

    const targetRef = assistantAssignmentRef(db, targetLab.id, assignment.uid);
    const [targetSnap, studentInCourse, sessions] = await Promise.all([
      tx.get(targetRef),
      tx.get(studentMembershipRef(db, assignment.courseId, assignment.uid)),
      tx.get(sessionsListingAsprak(db, assignment.uid)),
    ]);
    if (targetSnap.exists && targetSnap.get('active') === true) {
      throw conflict('ALREADY_ASSIGNED', 'Asprak is already assigned to the target lab');
    }
    if (studentInCourse.exists && studentInCourse.get('active') === true) {
      throw conflict('ROLE_CONFLICT', 'Account is a Praktikan in this course');
    }
    const now = clock.now().getTime();
    const unfinished = sessions.docs.some((doc) => {
      const end = doc.get('endAt') as Timestamp | undefined;
      return doc.get('labId') === assignment.labId && doc.get('archived') !== true && end !== undefined && end.toMillis() > now;
    });
    if (unfinished) {
      throw conflict('ASPRAK_HAS_FUTURE_SESSIONS', 'Asprak is listed on an unfinished session in the current lab');
    }

    const stamp = FieldValue.serverTimestamp();
    tx.update(ref, { active: false, transferredTo: targetLab.id, endedAt: stamp, updatedAt: stamp });
    const moved = {
      courseId: assignment.courseId,
      labId: targetLab.id,
      uid: assignment.uid,
      active: true,
      name: assignment.name,
      nim: assignment.nim,
    };
    tx.set(targetRef, {
      ...moved,
      assignedBy: actor.uid,
      transferredFrom: assignment.labId,
      ...(targetSnap.exists ? {} : { createdAt: stamp }),
      updatedAt: stamp,
    }, { merge: true });
    writeAudit(tx, auditRef, {
      actorUid: actor.uid,
      action: 'assistant.transfer',
      targetId: targetRef.id,
      courseId: assignment.courseId,
      reason: input.reason,
      details: { fromLabId: assignment.labId, toLabId: targetLab.id, uid: assignment.uid, fromAssignmentId: assignmentId },
    });
    return { id: targetRef.id, ...moved };
  });
}
