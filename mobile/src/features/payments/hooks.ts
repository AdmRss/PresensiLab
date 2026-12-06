import { collection, doc, onSnapshot, query, where, type DocumentData, type DocumentSnapshot } from 'firebase/firestore';

import { getFirebase } from '@/lib/firebase';
import { useLive, type Live } from '@/lib/useLive';
import { toDate, toFine } from '@/features/sessions/hooks';
import type { Fine } from '@/features/sessions/types';

import type { Payment } from './types';

// Payment listeners matching firestore.rules: attempts are read by their owner only; paid
// fines of a course by its Aslab (managesCourse).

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
const NO_FINES: Fine[] = [];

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

// Aslab Keuangan: paid fines of the active course, newest payment first.
export function useCoursePaidFines(courseId: string | null): Live<Fine[]> {
  return useLive(courseId ? `paid-fines:${courseId}` : null, NO_FINES, (next, fail) =>
    onSnapshot(
      query(collection(db(), 'fines'), where('courseId', '==', courseId), where('status', '==', 'paid')),
      (snap) =>
        next(
          snap.docs
            .map(toFine)
            .sort((a, b) => (b.paidAt?.getTime() ?? 0) - (a.paidAt?.getTime() ?? 0)),
        ),
      fail,
    ),
  );
}
