import { FieldValue, Timestamp, type Firestore } from 'firebase-admin/firestore';

import { CHECKOUT_TIMEOUT_MS, type ProviderStatus } from '../../adapters/duitku';
import type { Clock } from '../../lib/clock';
import { notFound } from '../../lib/errors';
import { fineDocRef, paymentRef, toFine, toPayment, type Payment } from './repository';

// A `creating` attempt younger than this may still be waiting for Duitku's createInvoice
// answer in another request: it is never failed on a "not found" status.
export const CREATING_GRACE_MS = CHECKOUT_TIMEOUT_MS + 10_000;
export const creatingInFlight = (payment: Payment, now: Date) =>
  payment.state === 'creating' && (!payment.createdAt || now.getTime() - payment.createdAt.getTime() < CREATING_GRACE_MS);

export type Outcome = ProviderStatus | { kind: 'success'; statusCode: string; amountIdr: number | null; reference: string | null };
export type ReconcileResult = { payment: Payment; change: 'settled' | 'failed' | 'expired' | null; fineId: string; uid: string };

// PAY-003/005, BR-013, D-030. Applies a verified provider outcome to the attempt and its fine
// in ONE transaction. Idempotent: an attempt already in a final state is never changed again,
// except that a verified success is accepted after local expiry. Amount mismatches never settle.
export async function applyOutcome(db: Firestore, clock: Clock, orderId: string, outcome: Outcome): Promise<ReconcileResult> {
  const now = clock.now();
  return db.runTransaction(async (tx) => {
    const paySnap = await tx.get(paymentRef(db, orderId));
    if (!paySnap.exists) throw notFound('Payment');
    const payment = toPayment(paySnap);
    const fineSnap = await tx.get(fineDocRef(db, payment.fineId));
    if (!fineSnap.exists) throw notFound('Fine');
    const fine = toFine(fineSnap);
    const at = Timestamp.fromDate(now);
    const touch = { updatedAt: FieldValue.serverTimestamp() };
    const base = { fineId: payment.fineId, uid: payment.uid };
    const clearActive = () => {
      if (fine.activeAttemptId === orderId) tx.update(fineDocRef(db, fine.id), { activeAttemptId: null, ...touch });
    };

    if (outcome.kind === 'success') {
      if (outcome.amountIdr !== null && outcome.amountIdr !== payment.amountIdr) {
        console.warn(`[payments] ${orderId}: amount mismatch, not settled`);
        tx.update(paymentRef(db, orderId), { providerStatus: 'AMOUNT_MISMATCH', ...touch });
        return { payment, change: null, ...base };
      }
      if (payment.state === 'success') return { payment, change: null, ...base };
      const settles = fine.status === 'unpaid';
      // [P2] a second distinct success for an already paid fine: keep both payments and flag
      // it for operator reconciliation.
      if (!settles) console.warn(`[payments] ${orderId}: success for an already paid fine, flagged`);
      tx.update(paymentRef(db, orderId), {
        state: 'success',
        verifiedAt: at,
        providerStatus: settles ? outcome.statusCode : 'SECOND_SUCCESS',
        providerReference: outcome.reference ?? payment.providerReference,
        ...touch,
      });
      if (settles) tx.update(fineDocRef(db, fine.id), { status: 'paid', paidAt: at, activeAttemptId: orderId, ...touch });
      return { payment: { ...payment, state: 'success' }, change: settles ? 'settled' : null, ...base };
    }

    const providerStatus = outcome.statusCode;
    if (outcome.kind === 'pending') {
      if (payment.state === 'creating' || payment.state === 'pending') tx.update(paymentRef(db, orderId), { providerStatus, ...touch });
      return { payment, change: null, ...base };
    }
    if (outcome.kind === 'failed') {
      if (payment.state === 'success' || payment.state === 'failed') return { payment, change: null, ...base };
      tx.update(paymentRef(db, orderId), { state: 'failed', providerStatus, ...touch });
      clearActive();
      return { payment: { ...payment, state: 'failed' }, change: 'failed', ...base };
    }
    // not_found (D-030): nonpayable only when nobody can still pay it.
    if (payment.state === 'creating' && !payment.checkoutUrl && !creatingInFlight(payment, now)) {
      tx.update(paymentRef(db, orderId), { state: 'failed', providerStatus, ...touch });
      clearActive();
      return { payment: { ...payment, state: 'failed' }, change: 'failed', ...base };
    }
    if (payment.state === 'pending' && payment.expiresAt && now.getTime() >= payment.expiresAt.getTime()) {
      tx.update(paymentRef(db, orderId), { state: 'expired', providerStatus, ...touch });
      clearActive();
      return { payment: { ...payment, state: 'expired' }, change: 'expired', ...base };
    }
    return { payment, change: null, ...base };
  });
}
