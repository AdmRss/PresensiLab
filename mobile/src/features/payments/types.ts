import type { Fine } from '@/features/sessions/types';

export type PaymentState = 'creating' | 'pending' | 'success' | 'failed' | 'expired';

export type Payment = {
  id: string; // merchantOrderId
  fineId: string;
  uid: string;
  amountIdr: number;
  state: PaymentState;
  checkoutUrl: string | null;
  expiresAt: Date | null;
  verifiedAt: Date | null;
  createdAt: Date | null;
};

// Shape returned by checkout and check-status (backend paymentView).
export type PaymentView = {
  fineId: string;
  fineStatus: 'unpaid' | 'paid';
  attempt: {
    orderId: string;
    state: PaymentState;
    checkoutUrl: string | null;
    expiresAt: string | null;
  } | null;
};

export type PaymentHistoryRow = {
  id: string;
  sessionTitle: string;
  billDate: Date | null; // when the fine was created
  amountIdr: number;
  transactionAt: Date | null; // verified time for a success, otherwise when the attempt began
  state: PaymentState;
};

// Riwayat pembayaran (PAY-004): one row per attempt, joined to the owner's fines (both own
// reads), newest first.
export function paymentHistory(payments: Payment[], fines: Fine[]): PaymentHistoryRow[] {
  const byId = new Map(fines.map((f) => [f.id, f]));
  return payments
    .map((p) => {
      const fine = byId.get(p.fineId);
      return {
        id: p.id,
        sessionTitle: fine?.sessionTitle || 'Denda keterlambatan',
        billDate: fine?.createdAt ?? null,
        amountIdr: p.amountIdr,
        transactionAt: p.state === 'success' ? (p.verifiedAt ?? p.createdAt) : p.createdAt,
        state: p.state,
      };
    })
    .sort((a, b) => (b.transactionAt?.getTime() ?? 0) - (a.transactionAt?.getTime() ?? 0));
}

// "Bayar" is offered while the fine is unpaid and no attempt is still being created.
export const canPay = (fine: Pick<Fine, 'status'>, attempt: Pick<Payment, 'state'> | null) =>
  fine.status === 'unpaid' && attempt?.state !== 'creating';

// A pending attempt whose link is still valid can be reopened without a new checkout.
export const reusableUrl = (attempt: Payment | null, now: Date) =>
  attempt?.state === 'pending' && attempt.checkoutUrl && attempt.expiresAt && attempt.expiresAt > now
    ? attempt.checkoutUrl
    : null;
