import type { Firestore } from 'firebase-admin/firestore';

// Deterministic IDs (A-005): one attendance, one leave request and at most one fine per
// student per session, so a repeated or concurrent check-in can never duplicate them.
export const recordId = (sessionId: string, uid: string) => `${sessionId}_${uid}`;
export const attendanceRef = (db: Firestore, sessionId: string, uid: string) => db.doc(`attendance/${recordId(sessionId, uid)}`);
export const leaveRef = (db: Firestore, sessionId: string, uid: string) => db.doc(`leave_requests/${recordId(sessionId, uid)}`);
export const fineRef = (db: Firestore, sessionId: string, uid: string) => db.doc(`fines/${recordId(sessionId, uid)}`);

