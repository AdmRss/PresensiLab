import { collection, doc, onSnapshot, query, where, type DocumentData, type DocumentSnapshot } from 'firebase/firestore';

import { getFirebase } from '@/lib/firebase';
import { useLive, type Live } from '@/lib/useLive';
import { toDate } from '@/features/sessions/hooks';

import type { Payment } from './types';

// Payment listeners matching firestore.rules: attempts are read by their owner only. The
// Aslab's paid fines (Keuangan) live in features/dashboard/hooks.ts, bounded by period.

const db = () => getFirebase().db;

const toPayment = (snap: DocumentSnapshot<DocumentData>): Payment => {
  const d = snap.data() ?? {};
  return {
    id: snap.id,
    fineId: d.fineId,
    uid: d.uid,
    amountIdr: d.amountIdr,
    state: d.state,
    checkoutUrl: d.checkoutUrl ?? null,
    expiresAt: toDate(d.expiresAt),
    verifiedAt: toDate(d.verifiedAt),
    createdAt: toDate(d.createdAt),
  };
};

const NO_PAYMENTS: Payment[] = [];

// The fine's active attempt (owner read by ID).
export function usePayment(orderId: string | null): Live<Payment | null> {
  return useLive<Payment | null>(orderId ? `payment:${orderId}` : null, null, (next, fail) =>
    onSnapshot(
      doc(db(), 'payments', orderId!),
      (s) => next(s.exists() ? toPayment(s) : null),
      fail,
    ),
  );
}

export function useMyPayments(uid: string | undefined): Live<Payment[]> {
  return useLive(uid ? `my-payments:${uid}` : null, NO_PAYMENTS, (next, fail) =>
    onSnapshot(
      query(collection(db(), 'payments'), where('uid', '==', uid)),
      (snap) => next(snap.docs.map(toPayment)),
      fail,
    ),
  );
}
