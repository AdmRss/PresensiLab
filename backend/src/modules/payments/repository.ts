import { randomBytes } from 'node:crypto';

import type { DocumentSnapshot, Firestore } from 'firebase-admin/firestore';

export const paymentRef = (db: Firestore, orderId: string) => db.doc(`payments/${orderId}`);
export const fineDocRef = (db: Firestore, fineId: string) => db.doc(`fines/${fineId}`);

// Unique merchant order ID (≤ 50 chars, official Sanitizer limit). Generated BEFORE the
// reservation transaction: no random IDs inside transaction callbacks.
export const newOrderId = (nowMs: number) => `PL${nowMs.toString(36).toUpperCase()}${randomBytes(4).toString('hex').toUpperCase()}`;

export type PaymentState = 'creating' | 'pending' | 'success' | 'failed' | 'expired';
export const isActiveState = (s: PaymentState) => s === 'creating' || s === 'pending';

export type Payment = {
  id: string;
  fineId: string;
  uid: string;
  amountIdr: number;
  state: PaymentState;
  checkoutUrl: string | null;
  expiresAt: Date | null;
  providerReference: string | null;
  createdAt: Date | null;
};

export function toPayment(snap: DocumentSnapshot): Payment {
  const d = snap.data() ?? {};
  return {
    id: snap.id,
    fineId: d.fineId,
    uid: d.uid,
    amountIdr: d.amountIdr,
    state: d.state,
    checkoutUrl: d.checkoutUrl ?? null,
    expiresAt: d.expiresAt?.toDate?.() ?? null,
    providerReference: d.providerReference ?? null,
    createdAt: d.createdAt?.toDate?.() ?? null,
  };
}

export type Fine = {
  id: string;
  uid: string;
  courseId: string;
  labId: string;
  sessionId: string;
  name: string;
  amountIdr: number;
  status: 'unpaid' | 'paid';
  activeAttemptId: string | null;
  sessionTitle: string;
};

export function toFine(snap: DocumentSnapshot): Fine {
  const d = snap.data() ?? {};
  return {
    id: snap.id,
    uid: d.uid,
    courseId: d.courseId,
    labId: d.labId,
    sessionId: d.sessionId,
    name: d.name ?? '',
    amountIdr: d.amountIdr,
    status: d.status,
    activeAttemptId: d.activeAttemptId ?? null,
    sessionTitle: d.sessionTitle ?? '',
  };
}

export const paymentView = (fine: Pick<Fine, 'id' | 'status'>, attempt: Payment | null) => ({
  fineId: fine.id,
  fineStatus: fine.status,
  attempt: attempt
    ? { orderId: attempt.id, state: attempt.state, checkoutUrl: attempt.checkoutUrl, expiresAt: attempt.expiresAt?.toISOString() ?? null }
    : null,
});
export type PaymentView = ReturnType<typeof paymentView>;
