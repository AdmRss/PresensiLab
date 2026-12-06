import { FieldValue, Timestamp, type Firestore, type Transaction } from 'firebase-admin/firestore';

import { newAuditRef, writeAudit } from '../../lib/audit';
import type { Clock } from '../../lib/clock';
import { AppError, conflict, notFound, unprocessable } from '../../lib/errors';
import { requireLabAssistant } from '../../lib/scope';
import { jakartaDate, MINUTE_MS } from '../../lib/time';
import type { Actor } from '../../middleware/auth';
import { courseRef, labRef, toLab } from '../labs/repository';
import {
  recordsOfSession,
  sessionRef,
  sessionsOfAsprakOnDay,
  sessionsOfLabOnDay,
  toSession,
  type PolicySnapshot,
  type Session,
} from './repository';
import type { CreateSessionInput, UpdateSessionInput } from './schemas';

// SCH-002, SES-001/002, BR-005/007/008, A-018/020. Every command re-reads the session and
// the actor's CURRENT Asprak assignment for the session's lab inside its transaction.

const MAX_DURATION_MS = 6 * 60 * MINUTE_MS;
export const OPEN_EARLY_MS = 15 * MINUTE_MS; // A-020

export function intervalError(startAt: Date, endAt: Date): AppError | null {
  const fail = (message: string) => new AppError(400, 'VALIDATION_FAILED', 'Invalid session interval', { endAt: [message] });
  if (endAt.getTime() <= startAt.getTime()) return fail('End must be after start');
  if (endAt.getTime() - startAt.getTime() > MAX_DURATION_MS) return fail('A session lasts at most 6 hours');
  if (jakartaDate(startAt) !== jakartaDate(new Date(endAt.getTime() - 1))) return fail('Start and end must be on the same day (WIB)');
  return null;
}

// Half-open [start, end): sessions that touch at a boundary do not overlap (BR-007).
export const overlaps = (a: { startAt: Date; endAt: Date }, b: { startAt: Date; endAt: Date }) =>
  a.startAt.getTime() < b.endAt.getTime() && b.startAt.getTime() < a.endAt.getTime();

type Candidate = { labId: string; uids: string[]; startAt: Date; endAt: Date; excludeId?: string };

// One overlap query per lab and per Asprak on that day (A-018: read before write, not serialized).
async function assertNoOverlap(db: Firestore, tx: Transaction, c: Candidate) {
  const day = jakartaDate(c.startAt);
  const clashes = (docs: FirebaseFirestore.QueryDocumentSnapshot[]) =>
    docs.map(toSession).some((s) => s.id !== c.excludeId && !s.archived && overlaps(s, c));
  const [labSnap, ...asprakSnaps] = await Promise.all([
    tx.get(sessionsOfLabOnDay(db, c.labId, day)),
    ...c.uids.map((uid) => tx.get(sessionsOfAsprakOnDay(db, uid, day))),
  ]);
  if (clashes(labSnap.docs)) throw conflict('SESSION_CONFLICT_LAB', 'Overlaps another session in this lab');
  if (asprakSnaps.some((snap) => clashes(snap.docs))) throw conflict('SESSION_CONFLICT_ASPRAK', 'Overlaps another session of this Asprak');
}

async function loadSession(db: Firestore, tx: Transaction, sessionId: string, actor: Actor): Promise<Session> {
  const snap = await tx.get(sessionRef(db, sessionId));
  if (!snap.exists) throw notFound('Session');
  const session = toSession(snap);
  await requireLabAssistant(db, tx, session.labId, actor.uid);
  return session;
}

// Edits and archive are allowed only before the first opening and before the scheduled end.
function assertEditable(session: Session, now: Date) {
  if (session.archived) throw conflict('SESSION_ARCHIVED', 'Session is archived');
  if (session.firstOpenedAt || session.status !== 'scheduled') throw conflict('SESSION_ALREADY_OPENED', 'Session was already opened');
  if (now.getTime() >= session.endAt.getTime()) throw conflict('SESSION_PAST', 'Session already ended');
}

export async function createSession(db: Firestore, clock: Clock, actor: Actor, input: CreateSessionInput): Promise<Session> {
  const bad = intervalError(input.startAt, input.endAt);
  if (bad) throw bad;
  const ref = db.collection('sessions').doc(); // ID generated before the transaction
  const now = clock.now();

  return db.runTransaction(async (tx) => {
    const labSnap = await tx.get(labRef(db, input.labId));
    if (!labSnap.exists) throw notFound('Lab');
    const lab = toLab(labSnap);
    await requireLabAssistant(db, tx, lab.id, actor.uid);
    if (lab.archived) throw conflict('LAB_ARCHIVED', 'Lab is archived');
    if (input.startAt.getTime() <= now.getTime()) throw unprocessable('SESSION_IN_PAST', 'Start must be in the future');
    await assertNoOverlap(db, tx, { labId: lab.id, uids: [actor.uid], startAt: input.startAt, endAt: input.endAt });

    const session: Session = {
      id: ref.id,
      courseId: lab.courseId,
      labId: lab.id,
      title: input.title,
      classLabel: input.classLabel,
      pertemuan: input.pertemuan ?? null,
      startAt: input.startAt,
      endAt: input.endAt,
      localDate: jakartaDate(input.startAt),
      assignedAsprakUids: [actor.uid],
      status: 'scheduled',
      archived: false,
      firstOpenedAt: null,
      closedAt: null,
      policySnapshot: null,
    };
    const doc: Record<string, unknown> = { ...session };
    delete doc.id;
    const stamp = FieldValue.serverTimestamp();
    tx.create(ref, { ...doc, createdBy: actor.uid, createdAt: stamp, updatedAt: stamp });
    return session;
  });
}

export async function updateSession(
  db: Firestore,
  clock: Clock,
  actor: Actor,
  sessionId: string,
  input: UpdateSessionInput,
): Promise<Session> {
  const now = clock.now();
  return db.runTransaction(async (tx) => {
    const session = await loadSession(db, tx, sessionId, actor);
    assertEditable(session, now);

    const next: Session = { ...session, ...input, pertemuan: input.pertemuan === undefined ? session.pertemuan : input.pertemuan };
    const bad = intervalError(next.startAt, next.endAt);
    if (bad) throw bad;
    const timesChanged = input.startAt !== undefined || input.endAt !== undefined;
    if (timesChanged) {
      if (next.startAt.getTime() <= now.getTime()) throw unprocessable('SESSION_IN_PAST', 'Start must be in the future');
      await assertNoOverlap(db, tx, { labId: session.labId, uids: session.assignedAsprakUids, startAt: next.startAt, endAt: next.endAt, excludeId: session.id });
    }
    next.localDate = jakartaDate(next.startAt);

    tx.update(sessionRef(db, sessionId), {
      title: next.title,
      classLabel: next.classLabel,
      pertemuan: next.pertemuan,
      startAt: next.startAt,
      endAt: next.endAt,
      localDate: next.localDate,
      updatedAt: FieldValue.serverTimestamp(),
    });
    return next;
  });
}

export async function archiveSession(db: Firestore, clock: Clock, actor: Actor, sessionId: string, reason: string): Promise<Session> {
  const now = clock.now();
  const auditRef = newAuditRef(db);
  return db.runTransaction(async (tx) => {
    const session = await loadSession(db, tx, sessionId, actor);
    if (session.archived) return session; // idempotent
    assertEditable(session, now);
    const records = await Promise.all(
      (['attendance', 'leave_requests', 'fines'] as const).map((c) => tx.get(recordsOfSession(db, c, sessionId))),
    );
    if (records.some((snap) => !snap.empty)) throw conflict('SESSION_HAS_RECORDS', 'Session has attendance, leave or fines');

    tx.update(sessionRef(db, sessionId), {
      archived: true,
      archivedAt: FieldValue.serverTimestamp(),
      archivedBy: actor.uid,
      archiveReason: reason,
      updatedAt: FieldValue.serverTimestamp(),
    });
    writeAudit(tx, auditRef, { actorUid: actor.uid, action: 'session.archive', targetId: sessionId, courseId: session.courseId, reason });
    return { ...session, archived: true };
  });
}

export type OpenResult = { session: Session; firstOpening: boolean };

// SES-001 + BR-005: the first opening freezes the policy snapshot.
export async function openSession(db: Firestore, clock: Clock, actor: Actor, sessionId: string): Promise<OpenResult> {
  const now = clock.now();
  return db.runTransaction(async (tx) => {
    const session = await loadSession(db, tx, sessionId, actor);
    if (session.archived) throw conflict('SESSION_ARCHIVED', 'Session is archived');
    if (session.status === 'open') return { session, firstOpening: false }; // idempotent
    if (session.status === 'closed') throw conflict('SESSION_CLOSED', 'Session is closed; use reopen');
    if (now.getTime() < session.startAt.getTime() - OPEN_EARLY_MS) throw conflict('OPEN_TOO_EARLY', 'Opening starts 15 minutes before the scheduled start');
    if (now.getTime() >= session.endAt.getTime()) throw conflict('SESSION_ENDED', 'Scheduled end has passed');

    const [labSnap, courseSnap] = await Promise.all([tx.get(labRef(db, session.labId)), tx.get(courseRef(db, session.courseId))]);
    if (!labSnap.exists) throw notFound('Lab');
    const lab = toLab(labSnap);
    if (lab.archived) throw conflict('LAB_ARCHIVED', 'Lab is archived');
    if (lab.gracePeriodMin * MINUTE_MS > session.endAt.getTime() - session.startAt.getTime()) {
      throw unprocessable('POLICY_INCOMPATIBLE', 'Grace period is longer than the session');
    }

    const policySnapshot: PolicySnapshot = {
      startAt: session.startAt,
      endAt: session.endAt,
      latitude: lab.latitude,
      longitude: lab.longitude,
      radiusM: lab.radiusM,
      gracePeriodMin: lab.gracePeriodMin,
      fineAmountIdr: lab.fineAmountIdr,
      labName: lab.name,
      labCode: lab.code,
      locationLabel: lab.locationLabel,
      courseName: courseSnap.exists ? String(courseSnap.get('name') ?? session.courseId) : session.courseId,
    };
    const opened = Timestamp.fromDate(now);
    tx.update(sessionRef(db, sessionId), {
      status: 'open',
      firstOpenedAt: opened,
      firstOpenedBy: actor.uid,
      policySnapshot,
      updatedAt: FieldValue.serverTimestamp(),
    });
    return { session: { ...session, status: 'open', firstOpenedAt: now, policySnapshot }, firstOpening: true };
  });
}

export async function closeSession(db: Firestore, clock: Clock, actor: Actor, sessionId: string): Promise<Session> {
  const now = clock.now();
  return db.runTransaction(async (tx) => {
    const session = await loadSession(db, tx, sessionId, actor);
    if (session.status === 'closed') return session; // idempotent
    if (session.status !== 'open') throw conflict('SESSION_NOT_OPEN', 'Session is not open');
    tx.update(sessionRef(db, sessionId), {
      status: 'closed',
      closedAt: Timestamp.fromDate(now),
      closedBy: actor.uid,
      updatedAt: FieldValue.serverTimestamp(),
    });
    return { ...session, status: 'closed', closedAt: now };
  });
}

// SES-002 / BR-008: same Asia/Jakarta day as the scheduled start, strictly before the scheduled
// end, reason required and audited. The snapshot and the original cutoff never change.
export async function reopenSession(db: Firestore, clock: Clock, actor: Actor, sessionId: string, reason: string): Promise<Session> {
  const now = clock.now();
  const auditRef = newAuditRef(db);
  return db.runTransaction(async (tx) => {
    const session = await loadSession(db, tx, sessionId, actor);
    if (session.status === 'open') return session; // idempotent
    if (session.status !== 'closed') throw conflict('REOPEN_NOT_ALLOWED', 'Only a closed session can be reopened');
    if (jakartaDate(now) !== session.localDate || now.getTime() >= session.endAt.getTime()) {
      throw unprocessable('REOPEN_NOT_ALLOWED', 'Reopen only on the same day, before the scheduled end');
    }
    tx.update(sessionRef(db, sessionId), {
      status: 'open',
      closedAt: FieldValue.delete(),
      lastReopenedAt: Timestamp.fromDate(now),
      lastReopenedBy: actor.uid,
      reopenCount: FieldValue.increment(1),
      updatedAt: FieldValue.serverTimestamp(),
    });
    writeAudit(tx, auditRef, { actorUid: actor.uid, action: 'session.reopen', targetId: sessionId, courseId: session.courseId, reason });
    return { ...session, status: 'open', closedAt: null };
  });
}
