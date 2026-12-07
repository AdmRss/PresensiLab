import { FieldValue, Timestamp, type Firestore } from 'firebase-admin/firestore';

import { EXPIRY_MINUTES, GatewayRejected, GatewayUnknown, type PaymentGateway } from '../../adapters/duitku';
import type { Clock } from '../../lib/clock';
import { AppError, conflict, forbidden, notFound } from '../../lib/errors';
import { emitAfterCommit, type DomainEvents } from '../../lib/events';
import type { Actor } from '../../middleware/auth';
import { applyOutcome, creatingInFlight, type ReconcileResult } from './reconcile';
import { fineDocRef, isActiveState, newOrderId, paymentRef, paymentView, toFine, toPayment, type Fine, type Payment, type PaymentView } from './repository';

export type PaymentContext = {
  db: Firestore;
  clock: Clock;
  gateway: PaymentGateway | null;
  publicBaseUrl: string | null;
  events: DomainEvents;
};

const unavailable = () => new AppError(503, 'PAYMENT_UNAVAILABLE', 'Payment provider unavailable');

// `quietExpiry`: Bayar replaces an expired link right away, so "link expired" would only confuse.
function announce(ctx: PaymentContext, result: ReconcileResult, quietExpiry = false) {
  // Fine ID = {sessionId}_{uid}; neither component contains `_`.
  const event = { fineId: result.fineId, uid: result.uid, sessionId: result.fineId.split('_')[0] ?? '' };
  if (result.change === 'settled') emitAfterCommit(() => ctx.events.paymentSucceeded(event), 'paymentSucceeded');
  if (result.change === 'failed') emitAfterCommit(() => ctx.events.paymentFailed(event), 'paymentFailed');
  if (result.change === 'expired' && !quietExpiry) emitAfterCommit(() => ctx.events.paymentExpired(event), 'paymentExpired');
}

async function readOwnedFine(ctx: PaymentContext, actor: Actor, fineId: string): Promise<Fine> {
  const snap = await fineDocRef(ctx.db, fineId).get();
  if (!snap.exists) throw notFound('Fine');
  const fine = toFine(snap);
  if (fine.uid !== actor.uid) throw forbidden();
  return fine;
}

async function readPayment(ctx: PaymentContext, orderId: string | null): Promise<Payment | null> {
  if (!orderId) return null;
  const snap = await paymentRef(ctx.db, orderId).get();
  return snap.exists ? toPayment(snap) : null;
}

// Lazy reconciliation (PAY-005): ask Duitku about an attempt that is still active and apply
// the verified outcome. Provider unreachable → nothing changes (the attempt stays as it is).
async function reconcileWithProvider(ctx: PaymentContext, orderId: string, quietExpiry = false) {
  if (!ctx.gateway) throw unavailable();
  let status;
  try {
    status = await ctx.gateway.queryStatus(orderId);
  } catch (error) {
    if (error instanceof GatewayUnknown) throw unavailable();
    throw error;
  }
  const result = await applyOutcome(ctx.db, ctx.clock, orderId, status);
  announce(ctx, result, quietExpiry);
  return result;
}

// PAY-001/002, BR-013, A-019. The client sends only the fine ID. Reuse a pending unexpired
// attempt; reconcile a doubtful one first; otherwise reserve a new attempt atomically and call
// Duitku afterwards. A timeout leaves the attempt `creating` until "Cek status".
export async function checkout(ctx: PaymentContext, actor: Actor, fineId: string, email: string): Promise<PaymentView> {
  if (!ctx.gateway || !ctx.publicBaseUrl) throw unavailable();
  let fine = await readOwnedFine(ctx, actor, fineId);
  if (fine.status === 'paid') throw conflict('FINE_ALREADY_PAID', 'Fine is already paid');

  let attempt = await readPayment(ctx, fine.activeAttemptId);
  if (attempt && isActiveState(attempt.state)) {
    const fresh = attempt.state === 'pending' && attempt.expiresAt && ctx.clock.now().getTime() < attempt.expiresAt.getTime();
    if (fresh) return paymentView(fine, attempt);
    // Double tap: the other request is still waiting for Duitku; do not start a second one.
    if (creatingInFlight(attempt, ctx.clock.now())) throw conflict('PAYMENT_IN_PROGRESS', 'Another checkout is in progress');
    await reconcileWithProvider(ctx, attempt.id, true);
    fine = await readOwnedFine(ctx, actor, fineId);
    if (fine.status === 'paid') throw conflict('FINE_ALREADY_PAID', 'Fine is already paid');
    attempt = await readPayment(ctx, fine.activeAttemptId);
    if (attempt && attempt.state === 'pending') return paymentView(fine, attempt);
    if (attempt && attempt.state === 'creating') throw conflict('PAYMENT_IN_PROGRESS', 'Previous attempt still unresolved');
  }

  // Reserve (one transaction): re-read the fine; a concurrent tap that already reserved wins.
  const orderId = newOrderId(ctx.clock.now().getTime());
  const reserved = await ctx.db.runTransaction(async (tx) => {
    const fineSnap = await tx.get(fineDocRef(ctx.db, fineId));
    const current = toFine(fineSnap);
    if (current.status === 'paid') throw conflict('FINE_ALREADY_PAID', 'Fine is already paid');
    if (current.activeAttemptId) {
      const other = await tx.get(paymentRef(ctx.db, current.activeAttemptId));
      if (other.exists && isActiveState(toPayment(other).state)) return { mine: false, orderId: current.activeAttemptId, fine: current };
    }
    const at = Timestamp.fromDate(ctx.clock.now());
    tx.create(paymentRef(ctx.db, orderId), {
      fineId,
      uid: current.uid,
      courseId: current.courseId,
      labId: current.labId,
      amountIdr: current.amountIdr,
      state: 'creating',
      checkoutUrl: null,
      expiresAt: null,
      providerReference: null,
      providerStatus: null,
      createdAt: at,
      updatedAt: FieldValue.serverTimestamp(),
    });
    tx.update(fineDocRef(ctx.db, fineId), { activeAttemptId: orderId, updatedAt: FieldValue.serverTimestamp() });
    return { mine: true, orderId, fine: current };
  });
  if (!reserved.mine) {
    const other = await readPayment(ctx, reserved.orderId);
    if (other?.state === 'pending') return paymentView(reserved.fine, other);
    throw conflict('PAYMENT_IN_PROGRESS', 'Another checkout is in progress');
  }

  // External call OUTSIDE the transaction.
  const base = ctx.publicBaseUrl.replace(/\/+$/, '');
  try {
    const created = await ctx.gateway.createCheckout({
      orderId,
      amountIdr: reserved.fine.amountIdr,
      productDetails: `Denda keterlambatan: ${reserved.fine.sessionTitle}`,
      email,
      customerName: reserved.fine.name || 'Praktikan',
      callbackUrl: `${base}/api/v1/webhooks/duitku`,
      returnUrl: `${base}/payments/return`,
    });
    const expiresAt = new Date(ctx.clock.now().getTime() + EXPIRY_MINUTES * 60_000);
    await ctx.db.runTransaction(async (tx) => {
      const snap = await tx.get(paymentRef(ctx.db, orderId));
      if (toPayment(snap).state !== 'creating') return; // a callback or status check got there first
      tx.update(paymentRef(ctx.db, orderId), {
        state: 'pending',
        checkoutUrl: created.paymentUrl,
        providerReference: created.reference,
        expiresAt: Timestamp.fromDate(expiresAt),
        updatedAt: FieldValue.serverTimestamp(),
      });
    });
  } catch (error) {
    if (error instanceof GatewayRejected) {
      await applyOutcome(ctx.db, ctx.clock, orderId, { kind: 'failed', statusCode: error.statusCode, amountIdr: null, reference: null });
      throw new AppError(502, 'PAYMENT_PROVIDER_ERROR', 'Duitku rejected the checkout');
    }
    if (!(error instanceof GatewayUnknown)) throw error;
    console.warn(`[payments] ${orderId}: creation result unknown (${error.reason}); stays creating`);
  }
  const fineNow = toFine(await fineDocRef(ctx.db, fineId).get());
  return paymentView(fineNow, await readPayment(ctx, orderId));
}

// PAY-003/005: "Cek status" queries Duitku for the active attempt and reconciles.
export async function checkStatus(ctx: PaymentContext, actor: Actor, fineId: string): Promise<PaymentView> {
  const fine = await readOwnedFine(ctx, actor, fineId);
  const attempt = await readPayment(ctx, fine.activeAttemptId);
  if (attempt && isActiveState(attempt.state)) await reconcileWithProvider(ctx, attempt.id);
  const fineNow = toFine(await fineDocRef(ctx.db, fineId).get());
  return paymentView(fineNow, await readPayment(ctx, fineNow.activeAttemptId ?? attempt?.id ?? null));
}

// PAY-003, BR-013, D-029: verified Duitku callback. Signature and merchant code are checked
// by the gateway; the order and the stored amount here. A success is confirmed with a status
// query when Duitku answers (a verified signed callback still settles if the query is
// unreachable); other result codes are resolved by the status query. Returns false when the
// callback must not be acknowledged.
export async function handleCallback(ctx: PaymentContext, fields: Record<string, unknown>): Promise<boolean> {
  if (!ctx.gateway) throw unavailable();
  const verified = ctx.gateway.verifyCallback(fields);
  if (!verified) {
    console.warn('[duitku-callback] rejected: invalid signature or merchant');
    return false;
  }
  const payment = await readPayment(ctx, verified.orderId);
  if (!payment) {
    console.warn(`[duitku-callback] rejected: unknown order ${verified.orderId}`);
    return false;
  }
  if (payment.amountIdr !== verified.amountIdr) {
    console.warn(`[duitku-callback] rejected: amount mismatch for ${verified.orderId}`);
    return false;
  }

  let status = null;
  try {
    status = await ctx.gateway.queryStatus(verified.orderId);
  } catch (error) {
    if (!(error instanceof GatewayUnknown)) throw error;
  }
  let result: ReconcileResult;
  if (verified.resultCode === '00' && (!status || status.kind === 'success' || status.kind === 'not_found')) {
    result = await applyOutcome(ctx.db, ctx.clock, verified.orderId, {
      kind: 'success',
      statusCode: verified.resultCode,
      amountIdr: status?.kind === 'success' && status.amountIdr !== null ? status.amountIdr : verified.amountIdr,
      reference: verified.reference,
    });
  } else if (status) {
    result = await applyOutcome(ctx.db, ctx.clock, verified.orderId, status);
  } else {
    console.warn(`[duitku-callback] ${verified.orderId}: result ${verified.resultCode}, status unavailable; left unchanged`);
    return true;
  }
  announce(ctx, result);
  console.log(`[duitku-callback] ${verified.orderId}: ${result.change ?? 'no change'}`);
  return true;
}
