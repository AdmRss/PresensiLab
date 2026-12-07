import { FieldValue, type DocumentReference, type Firestore, type Transaction } from 'firebase-admin/firestore';

// Append-only audit log (A-015). Backend only; clients can never read or write it.
export type AuditAction =
  | 'student.insert'
  | 'assistant.assign'
  | 'membership.transfer'
  | 'assistant.transfer'
  | 'lab.archive'
  | 'session.archive'
  | 'session.reopen'
  | 'leave.decide'
  | 'import.commit';

export type AuditEntry = {
  actorUid: string;
  action: AuditAction;
  targetId: string;
  courseId: string;
  reason?: string;
  details?: Record<string, string | number | boolean | null>;
};

// The document reference is created before the transaction starts (no random IDs inside
// transaction callbacks, which may run more than once).
export const newAuditRef = (db: Firestore): DocumentReference => db.collection('audit_logs').doc();

export function writeAudit(tx: Transaction, ref: DocumentReference, entry: AuditEntry) {
  tx.create(ref, { ...entry, timestamp: FieldValue.serverTimestamp() });
}
